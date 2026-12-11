import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

function isWithinQuietHours(start?: string | null, end?: string | null): boolean {
  if (!start || !end) return false;
  const now = new Date();
  const hhmm = now.toTimeString().slice(0, 5);
  if (start <= end) {
    return hhmm >= start && hhmm <= end;
  }
  return hhmm >= start || hhmm <= end;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const {
      organizationId,
      recipientUserIds = [],
      title,
      body,
      priority = 'normal',
      channels = ['push'],
      data = {},
    } = await req.json();

    if (!organizationId || typeof organizationId !== 'string') {
      return new Response(JSON.stringify({ error: 'organizationId is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createAdminClient();
    const { data: callerRoles } = await admin
      .from('roles')
      .select('role')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .eq('status', 'active');

    const roles = (callerRoles ?? []).map((r) => r.role as string);
    if (roles.length === 0) {
      return new Response(JSON.stringify({ error: 'Forbidden: active organization membership required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const isStaffOrDirector = roles.includes('director') || roles.includes('teacher');
    const isSelfPushTest =
      Array.isArray(recipientUserIds) &&
      recipientUserIds.length === 1 &&
      recipientUserIds[0] === user.id &&
      Array.isArray(channels) &&
      channels.every((ch) => ch === 'push');

    if (!isStaffOrDirector && !isSelfPushTest) {
      return new Response(JSON.stringify({ error: 'Forbidden: only staff or directors can notify other users' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: users } = await admin
      .from('users')
      .select('id, email, phone, expo_push_token, quiet_hours_start, quiet_hours_end, notification_preferences')
      .eq('organization_id', organizationId)
      .in('id', recipientUserIds ?? []);

    const results: Array<{ userId: string; channel: string; status: string }> = [];

    for (const u of users ?? []) {
      const prefs = u.notification_preferences ?? { push: true, email: true, sms: false, emergency_bypass: true };
      const quiet = isWithinQuietHours(u.quiet_hours_start, u.quiet_hours_end);
      const bypassQuiet = priority === 'emergency' && prefs.emergency_bypass !== false;

      for (const channel of channels as string[]) {
        if (quiet && !bypassQuiet) {
          await admin.from('notifications').insert({
            organization_id: organizationId,
            user_id: u.id,
            channel,
            title,
            body,
            data,
            status: 'suppressed_quiet_hours',
          });
          results.push({ userId: u.id, channel, status: 'suppressed_quiet_hours' });
          continue;
        }

        let status = 'sent';
        if (channel === 'push' && prefs.push && u.expo_push_token) {
          await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ to: u.expo_push_token, title, body, data, sound: 'default' }),
          });
        } else if (channel === 'email' && prefs.email && Deno.env.get('RESEND_API_KEY')) {
          await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              from: Deno.env.get('RESEND_FROM_EMAIL') ?? 'TinyOs <hello@tinyos.app>',
              to: u.email,
              subject: title,
              text: body,
            }),
          });
        } else if (channel === 'sms' && (prefs.sms || priority === 'emergency') && u.phone) {
          const sid = Deno.env.get('TWILIO_ACCOUNT_SID');
          const token = Deno.env.get('TWILIO_AUTH_TOKEN');
          const from = Deno.env.get('TWILIO_FROM_NUMBER');
          if (sid && token && from) {
            const form = new URLSearchParams({ To: u.phone, From: from, Body: `${title}: ${body}` });
            await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
              method: 'POST',
              headers: {
                Authorization: `Basic ${btoa(`${sid}:${token}`)}`,
                'Content-Type': 'application/x-www-form-urlencoded',
              },
              body: form.toString(),
            });
          } else {
            status = 'queued';
          }
        }

        await admin.from('notifications').insert({
          organization_id: organizationId,
          user_id: u.id,
          channel,
          title,
          body,
          data,
          status,
          sent_at: status === 'sent' ? new Date().toISOString() : null,
        });
        results.push({ userId: u.id, channel, status });
      }
    }

    return new Response(JSON.stringify({ ok: true, results }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    const msg = err instanceof Error ? err.message : 'Internal error';
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

