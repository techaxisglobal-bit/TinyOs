import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const { action, organizationId } = await req.json();
    const admin = createAdminClient();

    if (!organizationId || typeof organizationId !== 'string') {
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

    if (action === 'request_deletion') {
      await admin
        .from('users')
        .update({
          full_name: 'Deleted User',
          phone: null,
          avatar_url: null,
          expo_push_token: null,
        })
        .eq('id', user.id);

      await admin.from('audit_logs').insert({
        organization_id: organizationId,
        actor_id: user.id,
        action: 'privacy.deletion_requested',
        target_table: 'users',
        target_id: user.id,
        metadata: { note: 'PII anonymized; statutory financial ledger retained.' },
      });

      return new Response(
        JSON.stringify({ ok: true, status: 'anonymized_pending_retention' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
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

