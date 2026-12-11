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
    { subject: string; headline: string; body: string; ctaLabel: string }
  > = {
    signup: {
      subject: 'Confirm your TinyOs email',
      headline: 'Verify your TinyOs account',
      body: 'Tap the button below to confirm your email address and finish setting up your TinyOs account.',
      ctaLabel: 'Confirm Email Address',
    },
    recovery: {
      subject: 'Reset your TinyOs password',
      headline: 'Reset your password',
      body: 'We received a request to reset your TinyOs password. This link expires automatically for your security.',
      ctaLabel: 'Choose New Password',
    },
    magiclink: {
      subject: 'Your TinyOs sign-in link',
      headline: 'Sign in to TinyOs',
      body: 'Use the one-tap button below to sign in securely to TinyOs.',
      ctaLabel: 'Sign In to TinyOs',
    },
    email_change: {
      subject: 'Confirm your new TinyOs email',
      headline: 'Confirm email change',
      body: 'Tap below to confirm your updated email address for TinyOs.',
      ctaLabel: 'Confirm New Email',
    },
  };

  const copy = copyByAction[actionType] ?? copyByAction.signup;
  const safeGreeting = escapeHtml(greeting);
  const safeBody = escapeHtml(copy.body);
  const safeHref = escapeHtml(verifyUrl);
  const safeOtp = escapeHtml(otpToken);
  const text = `${greeting}\n\n${copy.body}\n\n${verifyUrl}${otpToken ? `\n\nVerification code: ${otpToken}` : ''}\n\nIf you did not request this email, you can safely ignore it.`;
  const html = `
    <div style="background:#F8F6FC;padding:32px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#292747;">
      <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:20px;padding:28px;border:1px solid #C9C0F0;">
        <div style="font-size:20px;font-weight:800;color:#292747;margin-bottom:8px;">TinyOs</div>
        <h2 style="margin:0 0 12px;font-size:22px;color:#292747;">${escapeHtml(copy.headline)}</h2>
        <p style="margin:0 0 16px;font-size:15px;line-height:1.55;color:#292747;">${safeGreeting}</p>
        <p style="margin:0 0 24px;font-size:15px;line-height:1.55;color:#292747;">${safeBody}</p>
        <a href="${safeHref}" style="display:inline-block;background:#9588D9;color:#FFFFFF;text-decoration:none;font-weight:700;padding:14px 24px;border-radius:999px;">
          ${escapeHtml(copy.ctaLabel)}
        </a>
        ${otpToken ? `<p style="margin:20px 0 0;font-size:13px;color:#625E84;">One-time code: <strong style="color:#292747;">${safeOtp}</strong></p>` : ''}
        <p style="margin:24px 0 0;font-size:12px;color:#625E84;">If you did not request this email, you can safely ignore it.</p>
      </div>
    </div>
  `.trim();

  return { subject: copy.subject, text, html };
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
