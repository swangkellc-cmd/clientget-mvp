import Stripe from 'stripe';
import {getPool} from '../../../lib/db';

// Stripe webhook endpoint. This verifies that events genuinely came from Stripe
// (never trust unauthenticated success_url params like ?paid=1 as proof of payment)
// and persists subscription state to Postgres so /api/generate can enforce plan limits.
//
// Setup:
// 1. In the Stripe Dashboard, add an endpoint pointing to POST /api/webhook
//    listening for: checkout.session.completed, customer.subscription.updated,
//    customer.subscription.deleted, invoice.payment_failed.
// 2. Copy the signing secret into STRIPE_WEBHOOK_SECRET in your env.
// 3. Make sure DATABASE_URL is set and db/schema.sql has been applied.

// Reverse of the map in app/api/checkout/route.js — Stripe price id -> plan name.
function planForPriceId(priceId){
  const pairs = {
    [process.env.STRIPE_PRICE_STARTER]: 'starter',
    [process.env.STRIPE_PRICE_BUSINESS]: 'business',
    [process.env.STRIPE_PRICE_AGENCY]: 'agency'
  };
  return pairs[priceId] || null;
}

export async function POST(req){
  const sig = req.headers.get('stripe-signature');
  const secret = process.env.STRIPE_WEBHOOK_SECRET;

  if(!process.env.STRIPE_SECRET_KEY || !secret){
    return Response.json({error:'Stripe is not configured on this deployment.'},{status:503});
  }
  if(!sig){
    return Response.json({error:'Missing stripe-signature header.'},{status:400});
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
  const rawBody = await req.text(); // must be raw text, not parsed JSON, for signature verification

  let event;
  try{
    event = stripe.webhooks.constructEvent(rawBody, sig, secret);
  }catch(err){
    return Response.json({error:`Webhook signature verification failed: ${err.message}`},{status:400});
  }

  try{
    const pool = process.env.DATABASE_URL ? getPool() : null;

    switch(event.type){
      case 'checkout.session.completed': {
        const session = event.data.object;
        const userId = session.client_reference_id || session.metadata?.userId;
        const plan = session.metadata?.plan;
        if(pool && userId && plan && session.subscription){
          // Fetch the subscription to get its current period end.
          const sub = await stripe.subscriptions.retrieve(session.subscription);
          await pool.query(
            `insert into subscriptions(user_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_end)
             values ($1,$2,$3,$4,$5,to_timestamp($6))
             on conflict (stripe_subscription_id) do update set
               plan = excluded.plan, status = excluded.status, current_period_end = excluded.current_period_end, updated_at = now()`,
            [userId, session.customer, session.subscription, plan, sub.status, sub.current_period_end]
          );
        }else{
          console.log('checkout.session.completed missing userId/plan/subscription — skipping persistence', session.id);
        }
        break;
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const subscription = event.data.object;
        if(pool){
          const plan = planForPriceId(subscription.items?.data?.[0]?.price?.id) ;
          await pool.query(
            `update subscriptions set
               status = $2,
               current_period_end = to_timestamp($3),
               plan = coalesce($4, plan),
               updated_at = now()
             where stripe_subscription_id = $1`,
            [subscription.id, subscription.status, subscription.current_period_end, plan]
          );
        }
        break;
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object;
        if(pool && invoice.subscription){
          await pool.query(
            `update subscriptions set status = 'past_due', updated_at = now() where stripe_subscription_id = $1`,
            [invoice.subscription]
          );
        }
        break;
      }
      default:
        // Unhandled event types are fine to ignore.
        break;
    }
  }catch(err){
    // Signature was valid but persistence failed — return 500 so Stripe retries.
    console.error('Webhook handling error:', err);
    return Response.json({error:'Webhook handler failed.'},{status:500});
  }

  return Response.json({received:true});
}
