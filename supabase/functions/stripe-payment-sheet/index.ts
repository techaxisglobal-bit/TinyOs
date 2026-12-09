import Stripe from 'https://esm.sh/stripe@17.5.0?target=deno';
import { corsHeaders, createAdminClient, requireAuthUser } from '../_shared/supabaseAdmin.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const user = await requireAuthUser(req);
    const { invoiceId, method = 'card' } = await req.json();
    if (!invoiceId) {
      return new Response(JSON.stringify({ error: 'invoiceId is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createAdminClient();
    const { data: invoice, error: invError } = await admin
      .from('invoices')
      .select('*, organizations(stripe_account_id, name)')
      .eq('id', invoiceId)
      .single();

    if (invError || !invoice) {
      return new Response(JSON.stringify({ error: 'Invoice not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (invoice.guardian_user_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY');
    if (!stripeSecret) {
      return new Response(
        JSON.stringify({ error: 'Stripe secret key is not configured on server' }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const stripe = new Stripe(stripeSecret, { apiVersion: '2024-12-18.acacia' });
    const customer = await stripe.customers.create({
      email: user.email,
      metadata: { supabase_user_id: user.id, organization_id: invoice.organization_id },
    });

    const ephemeralKey = await stripe.ephemeralKeys.create(
      { customer: customer.id },
      { apiVersion: '2024-12-18.acacia' }
    );

    const paymentMethodTypes = method === 'ach' ? ['us_bank_account'] : ['card'];
    const connectedAccountId = invoice.organizations?.stripe_account_id;

    const paymentIntent = await stripe.paymentIntents.create({
      amount: invoice.total_cents,
      currency: 'usd',
      customer: customer.id,
      payment_method_types: paymentMethodTypes,
      metadata: {
        invoice_id: invoice.id,
        organization_id: invoice.organization_id,
        payer_user_id: user.id,
        method,
      },
      ...(connectedAccountId
        ? {
            transfer_data: { destination: connectedAccountId },
            application_fee_amount: Math.round(invoice.total_cents * 0.015),
          }
        : {}),
    });

    return new Response(
      JSON.stringify({
        paymentIntent: paymentIntent.client_secret,
        paymentIntentId: paymentIntent.id,
        ephemeralKey: ephemeralKey.secret,
        customer: customer.id,
        publishableKey: Deno.env.get('STRIPE_PUBLISHABLE_KEY') ?? '',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    if (err instanceof Response) return err;
    const message = err instanceof Error ? err.message : 'Internal error';
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

