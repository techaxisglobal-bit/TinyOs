import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const body = await req.json();
    const rawCode = String(body.code ?? body.token ?? '').trim();
    const childConfirmation = String(body.childNameConfirmation ?? '').trim();

    if (!rawCode) {
      return new Response(JSON.stringify({ error: 'Invite code is required', status: 'invalid' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createAdminClient();
    const upper = rawCode.toUpperCase();
    const nowIso = new Date().toISOString();

    const { data: candidate } = await admin
      .from('invites')
      .select('*')
      .or(`short_code.eq.${upper},token.eq.${rawCode}`)
      .maybeSingle();

    if (!candidate) {
      return new Response(JSON.stringify({ error: 'Invalid invite code', status: 'invalid' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (candidate.revoked_at) {
      return new Response(JSON.stringify({ error: 'Invite has been revoked', status: 'revoked' }), {
        status: 410,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (candidate.used_at || candidate.redeemed_at) {
      return new Response(JSON.stringify({ error: 'Invite has already been used', status: 'used' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (new Date(candidate.expires_at).getTime() <= Date.now()) {
      return new Response(JSON.stringify({ error: 'Invite has expired', status: 'expired' }), {
        status: 410,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (candidate.role === 'parent' && candidate.child_name_hint) {
      const normalizedHint = candidate.child_name_hint.trim().toLowerCase();
      const normalizedAnswer = childConfirmation.toLowerCase();
      if (!normalizedAnswer || !normalizedAnswer.includes(normalizedHint)) {
        return new Response(
          JSON.stringify({
            error: 'Please enter your child’s first name to confirm this family invite',
            status: 'child_mismatch',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }
    }

    // Atomic conditional claim so two concurrent requests cannot double-redeem
    const { data: invite, error: claimErr } = await admin
      .from('invites')
      .update({
        redeemed_by: user.id,
        redeemed_at: nowIso,
        used_at: nowIso,
      })
      .eq('id', candidate.id)
      .is('redeemed_at', null)
      .is('used_at', null)
      .is('revoked_at', null)
      .gt('expires_at', nowIso)
      .select()
      .maybeSingle();

    if (claimErr || !invite) {
      return new Response(JSON.stringify({ error: 'Invite could not be claimed', status: 'used' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const fallbackName =
      (user.user_metadata?.full_name as string) ||
      (user.email ? user.email.split('@')[0] : 'TinyOs Member');

    await admin.from('users').upsert({
      id: user.id,
      organization_id: invite.organization_id,
      email: user.email ?? invite.email ?? '',
      full_name: fallbackName,
    });

    const mappedProfileRole =
      invite.role === 'director'
        ? 'center_admin'
        : invite.role === 'teacher'
          ? 'teacher'
          : 'parent';

    await admin.from('profiles').upsert({
      id: user.id,
      organization_id: invite.organization_id,
      center_id: invite.organization_id,
      name: fallbackName,
      full_name: fallbackName,
      email: user.email ?? invite.email ?? '',
      role: mappedProfileRole,
      onboarding_completed: true,
    });

    await admin.from('center_members').upsert(
      {
        user_id: user.id,
        center_id: invite.organization_id,
        role: mappedProfileRole,
      },
      { onConflict: 'user_id,center_id' }
    );

    await admin.from('roles').upsert(
      {
        organization_id: invite.organization_id,
        user_id: user.id,
        role: invite.role,
        site_id: invite.site_id ?? null,
        classroom_ids: invite.classroom_id ? [invite.classroom_id] : [],
        status: 'active',
      },
      { onConflict: 'organization_id,user_id,role' }
    );

    if (invite.role === 'parent' && invite.child_id) {
      await admin.from('guardians').upsert(
        {
          organization_id: invite.organization_id,
          user_id: user.id,
          child_id: invite.child_id,
          relationship: 'Parent',
          can_pickup: true,
        },
        { onConflict: 'user_id,child_id' }
      );
      await admin.from('child_guardians').upsert(
        {
          child_id: invite.child_id,
          parent_id: user.id,
          relationship: 'Parent',
          is_primary: true,
        },
        { onConflict: 'child_id,parent_id' }
      );
    }

    if (invite.role === 'teacher' && invite.site_id) {
      const { data: staffRow } = await admin
        .from('staff')
        .upsert(
          {
            organization_id: invite.organization_id,
            user_id: user.id,
            site_id: invite.site_id,
            title: 'Teacher',
          },
          { onConflict: 'organization_id,user_id' }
        )
        .select()
        .single();

      if (staffRow && invite.classroom_id) {
        await admin.from('staff_classroom_assignments').upsert(
          {
            organization_id: invite.organization_id,
            staff_id: staffRow.id,
            classroom_id: invite.classroom_id,
            is_primary: true,
          },
          { onConflict: 'staff_id,classroom_id' }
        );
        await admin.from('teacher_assignments').upsert(
          {
            teacher_id: user.id,
            classroom_id: invite.classroom_id,
          },
          { onConflict: 'teacher_id,classroom_id' }
        );
      }
    }

    await admin.from('audit_logs').insert({
      organization_id: invite.organization_id,
      actor_id: user.id,
      action: 'invite.redeemed',
      target_table: 'invites',
      target_id: invite.id,
      metadata: { role: invite.role, shortCode: invite.short_code },
    });

    return new Response(
      JSON.stringify({
        ok: true,
        organizationId: invite.organization_id,
        role: invite.role,
        siteId: invite.site_id,
        classroomId: invite.classroom_id,
        childId: invite.child_id,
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
