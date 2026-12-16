import { sendTransactionalEmail } from '../_shared/emailSender.ts';

interface AuthHookPayload {
  user?: {
    email?: string;
    user_metadata?: {
      full_name?: string;
    };
  };
  email_data?: {
    token?: string;
    token_hash?: string;
    redirect_to?: string;
    email_action_type?: string;
    site_url?: string;
  };
}

function decodeBase64Bytes(input: string): Uint8Array {
  const binary = atob(input);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function encodeBase64Bytes(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Verifies Supabase Auth Send Email Hook signatures using the Standard Webhooks specification
 * (https://www.standardwebhooks.com/). Requires SEND_EMAIL_HOOK_SECRET to fail closed.
 */
async function verifyStandardWebhookSignature(req: Request, rawBody: string): Promise<boolean> {
  const hookSecret = Deno.env.get('SEND_EMAIL_HOOK_SECRET')?.trim();
  if (!hookSecret) return false;

  const msgId = req.headers.get('webhook-id');
  const msgTimestamp = req.headers.get('webhook-timestamp');
  const msgSignature = req.headers.get('webhook-signature');
  if (!msgId || !msgTimestamp || !msgSignature) return false;

  const tsNum = Number(msgTimestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Date.now() / 1000 - tsNum) > 300) {
    return false;
  }

  const secretPart = hookSecret.replace(/^v1,whsec_/, '').replace(/^whsec_/, '');
  const keyBytes = decodeBase64Bytes(secretPart);
  const signedContent = `${msgId}.${msgTimestamp}.${rawBody}`;
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedContent));
  const expectedSig = encodeBase64Bytes(new Uint8Array(sigBuf));

  return msgSignature
    .split(' ')
    .map((part) => part.trim())
    .some((part) => {
      const [version, signature] = part.split(',');
      return version === 'v1' && Boolean(signature) && timingSafeEqual(signature, expectedSig);
    });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildEmailContent(payload: AuthHookPayload): {
  subject: string;
  text: string;
  html: string;
} {
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/+$/, '') ?? '';
  const emailData = payload.email_data ?? {};
  const actionType = emailData.email_action_type ?? 'signup';
  const tokenHash = emailData.token_hash ?? '';
  const otpToken = emailData.token ?? '';
  const redirectTo = encodeURIComponent(emailData.redirect_to || 'tinyos://auth/callback');
  const verifyUrl = `${supabaseUrl}/auth/v1/verify?token=${encodeURIComponent(tokenHash)}&type=${encodeURIComponent(actionType)}&redirect_to=${redirectTo}`;
  const fullName = payload.user?.user_metadata?.full_name?.trim();
  const greeting = fullName ? `Hi ${fullName},` : 'Hello,';

  const copyByAction: Record<
    string,
    { subject: string; otpSubjectLabel: string; headline: string; body: string; ctaLabel: string }
  > = {
    signup: {
      subject: 'Confirm your TinyOs email',
      otpSubjectLabel: 'verification code',
      headline: 'Verify your TinyOs email',
      body: 'Enter this code in TinyOs to confirm your email address:',
      ctaLabel: 'Confirm email address',
    },
    recovery: {
      subject: 'Reset your TinyOs password',
      otpSubjectLabel: 'password reset code',
      headline: 'Reset your TinyOs password',
      body: 'Enter this code in TinyOs to set a new password:',
      ctaLabel: 'Choose a new password',
    },
    magiclink: {
      subject: 'Your TinyOs sign-in link',
      otpSubjectLabel: 'sign-in code',
      headline: 'Sign in to TinyOs',
      body: 'Enter this code in TinyOs to sign in:',
      ctaLabel: 'Sign in to TinyOs',
    },
    email_change: {
      subject: 'Confirm your new TinyOs email',
      otpSubjectLabel: 'email change code',
      headline: 'Confirm your new TinyOs email',
      body: 'Enter this code in TinyOs to confirm your updated email address:',
      ctaLabel: 'Confirm new email',
    },
    reauthentication: {
      subject: 'Confirm your TinyOs action',
      otpSubjectLabel: 'security code',
      headline: 'Verify your identity in TinyOs',
      body: 'Enter this one-time security code in TinyOs to continue:',
      ctaLabel: 'Continue in TinyOs',
    },
  };

  const copy = copyByAction[actionType] ?? copyByAction.signup;
  const subject = otpToken ? `${otpToken} is your TinyOs ${copy.otpSubjectLabel}` : copy.subject;
  const safeGreeting = escapeHtml(greeting);
  const safeBody = escapeHtml(copy.body);
  const safeHref = escapeHtml(verifyUrl);
  const safeOtp = escapeHtml(otpToken);
  const text = `${greeting}\n\n${copy.body}${otpToken ? `\n\n${otpToken}` : ''}\n\nOr open on this device:\n${verifyUrl}\n\nIf you did not request this email, you can safely ignore it.`;
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1f1d36;background:#ffffff;padding:16px 0;max-width:520px;line-height:1.55;">
      <p style="margin:0 0 12px;font-size:15px;">${safeGreeting}</p>
      <p style="margin:0 0 16px;font-size:15px;">${safeBody}</p>
      ${otpToken ? `<p style="margin:0 0 20px;font-size:28px;font-weight:700;letter-spacing:4px;color:#1f1d36;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">${safeOtp}</p>` : ''}
      <p style="margin:0 0 20px;font-size:14px;">Or open directly on your phone: <a href="${safeHref}" style="color:#4b3f99;font-weight:600;">${escapeHtml(copy.ctaLabel)}</a></p>
      <p style="margin:24px 0 0;font-size:12px;color:#5b5778;">If you did not request this, you can safely ignore this message.</p>
    </div>
  `.trim();

  return { subject, text, html };
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const rawBody = await req.text();
  const validSig = await verifyStandardWebhookSignature(req, rawBody);
  if (!validSig) {
    return new Response(JSON.stringify({ error: 'Invalid auth email hook signature' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const payload = JSON.parse(rawBody) as AuthHookPayload;
    const recipient = payload.user?.email?.trim();
    if (!recipient) {
      return new Response(JSON.stringify({ error: 'Recipient email is missing' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const { subject, text, html } = buildEmailContent(payload);
    const result = await sendTransactionalEmail({
      to: recipient,
      subject,
      text,
      html,
      importance: 'high',
    });

    if (!result.sent) {
      return new Response(JSON.stringify({ error: result.reason ?? 'Email delivery failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true, provider: result.provider }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected auth-send-email error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
