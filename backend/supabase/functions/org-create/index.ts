import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 32);
  const suffix = crypto.randomUUID().slice(0, 6);
  return `${base || 'center'}-${suffix}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const body = await req.json();

    const fullName = String(body.fullName ?? user.user_metadata?.full_name ?? '').trim();
    const centerName = String(body.centerName ?? '').trim();
    const country = String(body.country ?? 'US').trim().toUpperCase().slice(0, 2);
    const timezone = String(body.timezone ?? 'America/Chicago').trim();
    const firstClassroom = body.firstClassroom as
      | { name?: string; ageGroup?: string; capacity?: number; targetRatioChildren?: number }
      | undefined;

    if (!centerName || centerName.length < 2) {
      return new Response(JSON.stringify({ error: 'Center name is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createAdminClient();

    const { data: org, error: orgErr } = await admin
      .from('organizations')
      .insert({
        name: centerName,
        slug: slugify(centerName),
        country,
        timezone,
      })
      .select()
      .single();

    if (orgErr || !org) {
      throw new Error(orgErr?.message ?? 'Failed to create organization');
    }

    const { data: site, error: siteErr } = await admin
      .from('sites')
      .insert({
        organization_id: org.id,
        name: `${centerName} — Main Campus`,
      })
      .select()
      .single();

    if (siteErr || !site) {
      throw new Error(siteErr?.message ?? 'Failed to create default site');
    }

    const displayName = fullName || user.email?.split('@')[0] || 'Center Admin';

    await admin.from('centers').upsert(
      {
        id: org.id,
        name: org.name,
        slug: org.slug,
        country,
        timezone,
      },
      { onConflict: 'id' }
    );

    await admin.from('users').upsert({
      id: user.id,
      organization_id: org.id,
      email: user.email ?? '',
      full_name: displayName,
      locale: body.locale === 'es' ? 'es' : 'en',
    });

    await admin.from('profiles').upsert({
      id: user.id,
      organization_id: org.id,
      center_id: org.id,
      name: displayName,
      full_name: displayName,
      email: user.email ?? '',
      locale: body.locale === 'es' ? 'es' : 'en',
      role: 'center_admin',
      onboarding_completed: true,
    });

    await admin.from('center_members').upsert(
      {
        user_id: user.id,
        center_id: org.id,
        role: 'center_admin',
      },
      { onConflict: 'user_id,center_id' }
    );

    await admin.from('roles').upsert(
      {
        organization_id: org.id,
        user_id: user.id,
        role: 'director',
        is_owner: true,
        site_id: site.id,
        status: 'active',
      },
      { onConflict: 'organization_id,user_id,role' }
    );

    let createdClassroom = null;
    if (firstClassroom?.name?.trim()) {
      const { data: room } = await admin
        .from('classrooms')
        .insert({
          organization_id: org.id,
          center_id: org.id,
          site_id: site.id,
          name: firstClassroom.name.trim(),
          age_group: firstClassroom.ageGroup ?? 'toddler',
          capacity: Math.max(1, Number(firstClassroom.capacity ?? 12)),
          target_ratio_children: Math.max(1, Number(firstClassroom.targetRatioChildren ?? 6)),
          target_ratio_staff: 1,
          color_token: 'coral',
        })
        .select()
        .single();
      createdClassroom = room;
    }

    await admin.from('audit_logs').insert({
      organization_id: org.id,
      actor_id: user.id,
      action: 'organization.created',
      target_table: 'organizations',
      target_id: org.id,
      metadata: { centerName, country, timezone },
    });

    return new Response(
      JSON.stringify({
        ok: true,
        organization: org,
        site,
        classroom: createdClassroom,
        role: 'director',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    if (err instanceof Response) return err;
    const msg = err instanceof Error ? err.message : 'Internal error';
    return new Response(JSON.stringify({ error: msg }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

