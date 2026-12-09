import { corsHeaders, createAdminClient } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const rawCode = String(body.code ?? body.token ?? '').trim();

    if (!rawCode) {
      return new Response(JSON.stringify({ valid: false, status: 'invalid' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createAdminClient();
    const upper = rawCode.toUpperCase();

    const { data: invite } = await admin
      .from('invites')
      .select('id, organization_id, role, child_name_hint, expires_at, used_at, redeemed_at, revoked_at')
      .or(`short_code.eq.${upper},token.eq.${rawCode}`)
      .maybeSingle();

    if (!invite) {
      return new Response(JSON.stringify({ valid: false, status: 'invalid' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (invite.revoked_at) {
      return new Response(JSON.stringify({ valid: false, status: 'revoked' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (invite.used_at || invite.redeemed_at) {
      return new Response(JSON.stringify({ valid: false, status: 'used' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (new Date(invite.expires_at).getTime() <= Date.now()) {
      return new Response(JSON.stringify({ valid: false, status: 'expired' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: org } = await admin
      .from('organizations')
      .select('name')
      .eq('id', invite.organization_id)
      .maybeSingle();

    return new Response(
      JSON.stringify({
        valid: true,
        status: 'valid',
        centerName: org?.name ?? 'TinyOs Center',
        role: invite.role,
        requiresChildConfirmation: invite.role === 'parent' && Boolean(invite.child_name_hint),
        childHintInitial: invite.child_name_hint ? `${invite.child_name_hint[0]}...` : null,
        expiresAt: invite.expires_at,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return new Response(JSON.stringify({ valid: false, status: 'invalid', error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

