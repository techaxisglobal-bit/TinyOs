import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

async function revokeAppleAuthorizationToken(authorizationCode?: string) {
  const clientId = Deno.env.get('APPLE_CLIENT_ID');
  const clientSecret = Deno.env.get('APPLE_CLIENT_SECRET');
  if (!authorizationCode || !clientId || !clientSecret) {
    return false;
  }

  try {
    // Exchange authorization code for a short-lived refresh/access token if needed, then revoke
    const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code: authorizationCode,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) return false;
    const tokenJson = (await tokenRes.json()) as { refresh_token?: string; access_token?: string };
    const tokenToRevoke = tokenJson.refresh_token ?? tokenJson.access_token;
    if (!tokenToRevoke) return false;

    const revokeRes = await fetch('https://appleid.apple.com/auth/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        token: tokenToRevoke,
        token_type_hint: tokenJson.refresh_token ? 'refresh_token' : 'access_token',
      }),
    });
    return revokeRes.ok;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action ?? '');
    const organizationId = typeof body.organizationId === 'string' ? body.organizationId : null;
    const appleAuthorizationCode =
      typeof body.appleAuthorizationCode === 'string' ? body.appleAuthorizationCode : undefined;
    const admin = createAdminClient();

    if (action === 'delete_account' || action === 'request_deletion') {
      const { data: activeRoles } = await admin
        .from('roles')
        .select('organization_id')
        .eq('user_id', user.id)
        .eq('status', 'active');

      const primaryOrgId = organizationId ?? activeRoles?.[0]?.organization_id ?? null;

      if (primaryOrgId) {
        await admin.from('audit_logs').insert({
          organization_id: primaryOrgId,
          actor_id: null,
          action: 'privacy.account_deleted',
          target_table: 'users',
          target_id: user.id,
          metadata: { note: 'Auth account and personal PII deleted per user request.' },
        });
      }

      const appleRevoked = await revokeAppleAuthorizationToken(appleAuthorizationCode);

      // Remove guardian access links, staff assignments, roles/memberships, and scrub user PII
      await Promise.all([
        admin.from('guardians').delete().eq('user_id', user.id),
        admin.from('roles').delete().eq('user_id', user.id),
        admin.from('memberships').delete().eq('user_id', user.id),
        admin
          .from('users')
          .update({
            email: `deleted-${user.id}@deleted.tinyos.local`,
            full_name: 'Deleted User',
            phone: null,
            avatar_url: null,
            expo_push_token: null,
            parent_kiosk_pin_hash: null,
          })
          .eq('id', user.id),
      ]);

      const { error: deleteAuthErr } = await admin.auth.admin.deleteUser(user.id);
      if (deleteAuthErr) {
        throw new Error(deleteAuthErr.message);
      }

      return new Response(
        JSON.stringify({
          ok: true,
          status: 'deleted',
          appleTokenRevoked: appleRevoked,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (!organizationId) {
      return new Response(JSON.stringify({ error: 'organizationId is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: membership } = await admin
      .from('roles')
      .select('id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();

    if (!membership) {
      return new Response(JSON.stringify({ error: 'Active membership in organization required' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'export') {
      const { data: guardianLinks } = await admin
        .from('guardians')
        .select('child_id')
        .eq('user_id', user.id);
      const childIds = (guardianLinks ?? []).map((g) => g.child_id);

      const [profile, children, attendance, logs, invoices] = await Promise.all([
        admin.from('users').select('*').eq('id', user.id).single(),
        childIds.length ? admin.from('children').select('*').in('id', childIds) : { data: [] },
        childIds.length ? admin.from('attendance_records').select('*').in('child_id', childIds) : { data: [] },
        childIds.length ? admin.from('activity_logs').select('*').in('child_id', childIds) : { data: [] },
        admin.from('invoices').select('*').eq('guardian_user_id', user.id),
      ]);

      await admin.from('audit_logs').insert({
        organization_id: organizationId,
        actor_id: user.id,
        action: 'privacy.data_export',
        target_table: 'users',
        target_id: user.id,
      });

      return new Response(
        JSON.stringify({
          exported_at: new Date().toISOString(),
          profile: profile.data,
          children: children.data,
          attendance_records: attendance.data,
          activity_logs: logs.data,
          invoices: invoices.data,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    if (err instanceof Response) return err;
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
