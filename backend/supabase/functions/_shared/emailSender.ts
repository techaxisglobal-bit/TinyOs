export interface SendEmailPayload {
  to: string;
  subject: string;
  text: string;
  html?: string;
  importance?: 'low' | 'normal' | 'high';
  replyTo?: string;
}

export interface SendEmailResult {
  sent: boolean;
  provider?: 'microsoft_graph' | 'resend';
  reason?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function fetchMicrosoftGraphToken(params: {
  tenantId: string;
  clientId: string;
  clientSecret: string;
}): Promise<string> {
  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(params.tenantId)}/oauth2/v2.0/token`;
  const form = new URLSearchParams({
    client_id: params.clientId,
    client_secret: params.clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });

  if (!res.ok) {
    throw new Error(`Microsoft OAuth token request failed (${res.status})`);
  }

  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) {
    throw new Error('Microsoft OAuth response missing access_token');
  }
  return json.access_token;
}

async function sendViaMicrosoftGraph(payload: SendEmailPayload): Promise<SendEmailResult | null> {
  const tenantId = Deno.env.get('MICROSOFT_GRAPH_TENANT_ID')?.trim();
  const clientId = Deno.env.get('MICROSOFT_GRAPH_CLIENT_ID')?.trim();
  const clientSecret = Deno.env.get('MICROSOFT_GRAPH_CLIENT_SECRET')?.trim();
  const sender =
    Deno.env.get('MICROSOFT_GRAPH_SENDER')?.trim() ||
    Deno.env.get('MICROSOFT_SMTP_FROM')?.trim();

  if (!tenantId || !clientId || !clientSecret || !sender) {
    return null;
  }

  const accessToken = await fetchMicrosoftGraphToken({ tenantId, clientId, clientSecret });
  const sendMailUrl = `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`;

  const htmlBody =
    payload.html ??
    `<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #292747; line-height: 1.5;"><p>${escapeHtml(payload.text).replace(/\n/g, '<br/>')}</p></div>`;

  const mailRes = await fetch(sendMailUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message: {
        subject: payload.subject,
        importance: payload.importance ?? 'normal',
        body: {
          contentType: 'HTML',
          content: htmlBody,
        },
        toRecipients: [
          {
            emailAddress: {
              address: payload.to,
            },
          },
        ],
        replyTo: [
          {
            emailAddress: {
              address: payload.replyTo?.trim() || sender,
            },
          },
        ],
      },
      saveToSentItems: false,
    }),
  });

  if (!mailRes.ok) {
    throw new Error(`Microsoft Graph sendMail failed (${mailRes.status})`);
  }

  return { sent: true, provider: 'microsoft_graph' };
}

async function sendViaResend(payload: SendEmailPayload): Promise<SendEmailResult | null> {
  const apiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  if (!apiKey) return null;

  const fromEmail =
    Deno.env.get('RESEND_FROM_EMAIL')?.trim() ||
    Deno.env.get('MICROSOFT_SMTP_FROM')?.trim() ||
    'TinyOs <hello@tinyos.app>';

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromEmail,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    }),
  });

  if (!res.ok) {
    throw new Error(`Resend API failed (${res.status})`);
  }

  return { sent: true, provider: 'resend' };
}

/** Sends transactional email using Microsoft Graph first, then Resend if configured. */
export async function sendTransactionalEmail(payload: SendEmailPayload): Promise<SendEmailResult> {
  const graphResult = await sendViaMicrosoftGraph(payload);
  if (graphResult) return graphResult;

  const resendResult = await sendViaResend(payload);
  if (resendResult) return resendResult;

  return { sent: false, reason: 'No email provider configured' };
}
