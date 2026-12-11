import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const body = await req.json().catch(() => ({}));

    const requestedName = String(
      body.fullName ?? user.user_metadata?.full_name ?? user.user_metadata?.name ?? ''
    ).trim();
    const acceptTerms = Boolean(body.acceptTerms);

    if (!requestedName || requestedName.length < 2) {
      return new Response(JSON.stringify({ error: 'Full name is required (at least 2 characters).' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!acceptTerms) {
      return new Response(
        JSON.stringify({ error: 'You must accept the Privacy Policy and Terms of Service.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const admin = createAdminClient();
    const providersRaw = Array.isArray(user.app_metadata?.providers)
      ? user.app_metadata.providers.map((p: unknown) => String(p))
      : [String(user.app_metadata?.provider ?? 'email')];
    const primaryProvider = String(user.app_metadata?.provider ?? providersRaw[0] ?? 'email');
    const nowIso = new Date().toISOString();

    // Check existing active roles/memberships first — never overwrite teacher/director role!
    const { data: existingRoles } = await admin
      .from('roles')
      .select('id, organization_id, role, status')
      .eq('user_id', user.id)
      .eq('status', 'active');

    let targetOrgId: string | null = existingRoles?.[0]?.organization_id ?? null;

    if (!targetOrgId) {
      const slug = `family-${user.id.slice(0, 8)}-${crypto.randomUUID().slice(0, 4)}`;
      const { data: familyOrg, error: orgErr } = await admin
        .from('organizations')
        .insert({
          name: `${requestedName.split(/\s+/)[0]}'s Family`,
          slug,
          country: 'US',
          timezone: String(body.timezone ?? 'America/Chicago'),
          is_personal_family: true,
        })
        .select('id')
        .single();

      if (orgErr || !familyOrg) {
        throw new Error(orgErr?.message ?? 'Could not create family workspace');
      }
      targetOrgId = familyOrg.id;
    }

    const { error: userErr } = await admin.from('users').upsert({
      id: user.id,
      organization_id: targetOrgId,
      email: user.email ?? '',
      full_name: requestedName,
      locale: 'en',
      auth_provider: primaryProvider,
      auth_providers: providersRaw,
      consent_signed_at: nowIso,
    });
    if (userErr) {
      throw new Error(userErr.message);
    }

    // Authoritative server-assigned role: parents can self-register only as 'parent'.
    if (!existingRoles || existingRoles.length === 0) {
      const { error: roleErr } = await admin.from('roles').insert({
        organization_id: targetOrgId,
        user_id: user.id,
        role: 'parent',
        is_owner: false,
        status: 'active',
      });
      if (roleErr) {
        throw new Error(roleErr.message);
      }
    }

    // Keep auth user_metadata synced for first-login Apple/Google display name persistence
    await admin.auth.admin
      .updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          full_name: requestedName,
          consent_signed_at: nowIso,
        },
      })
      .catch(() => {});

    return new Response(
      JSON.stringify({
        ok: true,
        organizationId: targetOrgId,
        role: existingRoles?.[0]?.role ?? 'parent',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    if (err instanceof Response) return err;
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
