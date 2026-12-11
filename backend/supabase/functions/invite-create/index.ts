import { sendTransactionalEmail } from '../_shared/emailSender.ts';
import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

function generateShortCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const body = await req.json();

    const organizationId = String(body.organizationId ?? '');
    const role = String(body.role ?? '') as 'teacher' | 'parent';
    const deliveryChannel = (body.deliveryChannel ?? 'email') as 'email' | 'sms' | 'code';
    const email = body.email ? String(body.email).trim().toLowerCase() : null;
    const recipientPhone = body.phone ? String(body.phone).trim() : null;
    const classroomId = body.classroomId ? String(body.classroomId) : null;
    const childId = body.childId ? String(body.childId) : null;
    const expiresInHours = Math.min(720, Math.max(1, Number(body.expiresInHours ?? 168)));

    if (!organizationId || (role !== 'teacher' && role !== 'parent')) {
      return new Response(JSON.stringify({ error: 'Valid organization and invite role required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createAdminClient();

    // Enforce Admin/Director caller check inside the same organization
    const { data: membership } = await admin
      .from('roles')
      .select('id, site_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .eq('role', 'director')
      .eq('status', 'active')
      .maybeSingle();

    if (!membership) {
      return new Response(JSON.stringify({ error: 'Only center admins can send invites' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let childNameHint: string | null = body.childNameHint ? String(body.childNameHint).trim() : null;
    if (childId && !childNameHint) {
      const { data: child } = await admin
        .from('children')
        .select('first_name')
        .eq('id', childId)
        .eq('organization_id', organizationId)
        .maybeSingle();
      if (child) childNameHint = child.first_name;
    }

    let siteId: string | null = membership.site_id ?? null;
    if (!siteId) {
      const { data: site } = await admin
        .from('sites')
        .select('id')
        .eq('organization_id', organizationId)
        .limit(1)
        .maybeSingle();
      siteId = site?.id ?? null;
    }

    const shortCode = generateShortCode();
    const expiresAt = new Date(Date.now() + expiresInHours * 3600 * 1000).toISOString();

    const { data: invite, error } = await admin
      .from('invites')
      .insert({
        organization_id: organizationId,
        site_id: siteId,
        classroom_id: role === 'teacher' ? classroomId : null,
        child_id: role === 'parent' ? childId : null,
        child_name_hint: role === 'parent' ? childNameHint : null,
        email,
        recipient_phone: recipientPhone,
        delivery_channel: deliveryChannel,
        role,
        short_code: shortCode,
        expires_at: expiresAt,
        created_by: user.id,
      })
      .select()
      .single();

    if (error || !invite) {
      throw new Error(error?.message ?? 'Failed to create invite');
    }

    await admin.from('audit_logs').insert({
      organization_id: organizationId,
      actor_id: user.id,
      action: 'invite.created',
      target_table: 'invites',
      target_id: invite.id,
      metadata: { role, deliveryChannel, shortCode, expiresAt },
    });

    const deepLink = `tinyos://join/${invite.short_code}`;

    if (deliveryChannel === 'email' && email) {
      await sendTransactionalEmail({
        to: email,
        subject: `You're invited to join TinyOs (${invite.role})`,
        text: `You have been invited to join TinyOs as a ${invite.role}.\n\nInvite code: ${invite.short_code}\nOpen in TinyOs: ${deepLink}\n\nThis code expires on ${invite.expires_at}.`,
      }).catch(() => {});
    }

    return new Response(
      JSON.stringify({
        ok: true,
        invite: {
          id: invite.id,
          shortCode: invite.short_code,
          token: invite.token,
          deepLink,
          role: invite.role,
          expiresAt: invite.expires_at,
        },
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

