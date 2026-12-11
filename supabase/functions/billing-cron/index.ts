import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

// Recurring invoice generator & reminder dispatcher (callable via cron or Director trigger)
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const cronSecret = Deno.env.get('BILLING_CRON_SECRET');
    const providedSecret = req.headers.get('x-cron-secret');
    const { organizationId } = await req.json();
    const admin = createAdminClient();

    if (!organizationId || typeof organizationId !== 'string') {
      return new Response(JSON.stringify({ error: 'organizationId is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let actorId: string | null = null;
    if (!(cronSecret && providedSecret === cronSecret)) {
      const user = await requireAuthUser(req);
      actorId = user.id;
      const { data: directorRole } = await admin
        .from('roles')
        .select('id')
        .eq('organization_id', organizationId)
        .eq('user_id', user.id)
        .eq('role', 'director')
        .eq('status', 'active')
        .maybeSingle();

      if (!directorRole) {
        return new Response(JSON.stringify({ error: 'Director role required' }), {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
    }

    const { data: openInvoices } = await admin
      .from('invoices')
      .select('id, invoice_number, guardian_user_id, total_cents, due_date, status')
      .eq('organization_id', organizationId)
      .in('status', ['open', 'overdue']);

    const today = new Date().toISOString().slice(0, 10);
    let markedOverdue = 0;

    for (const inv of openInvoices ?? []) {
      if (inv.status === 'open' && inv.due_date < today) {
        await admin.from('invoices').update({ status: 'overdue' }).eq('id', inv.id);
        markedOverdue += 1;
      }
    }

    await admin.from('audit_logs').insert({
      organization_id: organizationId,
      actor_id: actorId,
      action: 'billing.cycle_check',
      target_table: 'invoices',
      metadata: { checked: openInvoices?.length ?? 0, marked_overdue: markedOverdue },
    });

    return new Response(
      JSON.stringify({ ok: true, checked: openInvoices?.length ?? 0, markedOverdue }),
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

