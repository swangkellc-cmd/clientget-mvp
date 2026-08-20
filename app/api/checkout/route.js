import Stripe from 'stripe';
import {verifySessionToken, SESSION_COOKIE_NAME} from '../../../lib/auth';

const map={starter:'STRIPE_PRICE_STARTER',business:'STRIPE_PRICE_BUSINESS',agency:'STRIPE_PRICE_AGENCY'};

export async function POST(req){
  const form=await req.formData(); const plan=form.get('plan');
  if(!plan || !map[plan]){
    return Response.json({error:'Invalid plan selected.'},{status:400});
  }

  const origin = process.env.APP_URL || new URL(req.url).origin;

  // Once a database is configured, checkout requires an account so the webhook
  // can attribute the subscription to a user (via client_reference_id below).
  let userId = null;
  if(process.env.DATABASE_URL){
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    userId = await verifySessionToken(token);
    if(!userId){
      const signupUrl = new URL('/signup', origin);
      signupUrl.searchParams.set('plan', plan);
      return Response.redirect(signupUrl, 303);
    }
  }

  if(!process.env.STRIPE_SECRET_KEY || !process.env[map[plan]]){
    return Response.redirect(new URL('/dashboard?checkout=demo', origin), 303);
  }

  const stripe=new Stripe(process.env.STRIPE_SECRET_KEY);
  const session=await stripe.checkout.sessions.create({
    mode:'subscription',
    line_items:[{price:process.env[map[plan]],quantity:1}],
    success_url:`${origin}/dashboard?paid=1`,
    cancel_url:`${origin}/#pricing`,
    allow_promotion_codes:true,
    client_reference_id: userId || undefined,
    metadata: userId ? { userId, plan } : { plan }
  });
  return Response.redirect(session.url,303);
}
