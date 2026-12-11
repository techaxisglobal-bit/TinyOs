import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { createAdminClient } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  const signature = req.headers.get('stripe-signature');
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');

  if (!signature || !webhookSecret || !stripeSecret) {
    return new Response('Missing Stripe webhook configuration', { status: 400 });
  }

  const stripe = new Stripe(stripeSecret, { apiVersion: '2024-12-18.acacia' });
  const body = await req.text();

  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature, webhookSecret);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid signature';
    return new Response(`Webhook signature verification failed: ${msg}`, { status: 400 });
  }

  const admin = createAdminClient();

  if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object as Stripe.PaymentIntent;
    const invoiceId = pi.metadata?.invoice_id;
    const orgId = pi.metadata?.organization_id;
    const payerId = pi.metadata?.payer_user_id;
    const method = pi.metadata?.method === 'ach' ? 'ach' : 'card';

    if (invoiceId && orgId && payerId) {
      const receiptNumber = `RCPT-${new Date().getFullYear()}-${pi.id.slice(-6).toUpperCase()}`;

      const { data: payment } = await admin
        .from('payments')
        .upsert(
          {
            organization_id: orgId,
            invoice_id: invoiceId,
            payer_user_id: payerId,
            stripe_payment_intent_id: pi.id,
            method,
            amount_cents: pi.amount_received || pi.amount,
            status: 'succeeded',
            receipt_number: receiptNumber,
          },
          { onConflict: 'stripe_payment_intent_id' }
        )
        .select()
        .single();

      await admin
        .from('invoices')
        .update({ status: 'paid', paid_at: new Date().toISOString() })
        .eq('id', invoiceId);

      // Append-only ledger entry with idempotency key
      await admin.from('ledger_entries').insert({
        organization_id: orgId,
        invoice_id: invoiceId,
        payment_id: payment?.id ?? null,
        entry_type: 'payment',
        amount_cents: -(pi.amount_received || pi.amount),
        balance_after_cents: 0,
        description: `Stripe ${method.toUpperCase()} Payment (${receiptNumber})`,
        idempotency_key: `stripe_${pi.id}`,
        created_by: payerId,
      });

      await admin.from('audit_logs').insert({
        organization_id: orgId,
        actor_id: payerId,
        action: 'payment.succeeded',
        target_table: 'invoices',
        target_id: invoiceId,
        metadata: { payment_intent_id: pi.id, method, amount_cents: pi.amount },
      });
    }
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  });
});

