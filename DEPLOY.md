# Deploying CLIENTGET to Vercel

This assumes you want the full product (accounts, plan limits, real Stripe
subscriptions) rather than the open no-database demo mode. If you just want a
quick demo online, skip the database/auth steps below and deploy as-is —
`/dashboard` will work with no login and the canned demo campaign output.

## 1. Database (Supabase or Neon — either works)
1. Create a new Postgres project.
2. Copy its connection string. Supabase: Project Settings → Database →
   Connection string ("URI" mode, use the **pooled** connection for
   serverless). Neon: Dashboard → Connection Details.
3. Apply the schema:
   - Easiest: paste the contents of `db/schema.sql` into the Supabase SQL
     editor (or Neon's SQL console) and run it.
   - Or locally: set `DATABASE_URL` in `.env.local`, then `npm run migrate`.

## 2. Stripe
1. In the Stripe Dashboard, create 3 recurring monthly Prices (Starter $19,
   Business $39, Agency $79 — or your own amounts). Copy each `price_...` id.
2. Get your `STRIPE_SECRET_KEY` (Developers → API keys). Use a **test** key
   until you've verified the full flow end to end.
3. You'll add the webhook signing secret *after* the first deploy, once you
   have a live URL to point Stripe at (step 5).

## 3. Generate a session secret
```bash
openssl rand -base64 32
```
This becomes `SESSION_SECRET`. Keep it private — anyone with it can forge
login sessions.

## 4. Push to a Git repo and import into Vercel
1. Push this project to GitHub/GitLab/Bitbucket.
2. In Vercel: New Project → import the repo. Framework preset should
   auto-detect Next.js.
3. Before the first deploy, add these Environment Variables (Project
   Settings → Environment Variables), for both Production and Preview:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | from step 1 |
   | `DATABASE_SSL` | leave unset (defaults to SSL on, correct for Supabase/Neon) |
   | `SESSION_SECRET` | from step 3 |
   | `STRIPE_SECRET_KEY` | from step 2 |
   | `STRIPE_PRICE_STARTER` / `STRIPE_PRICE_BUSINESS` / `STRIPE_PRICE_AGENCY` | from step 2 |
   | `STRIPE_WEBHOOK_SECRET` | placeholder for now, real value in step 5 |
   | `APP_URL` | `https://<your-vercel-domain>` |
   | `OPENAI_API_KEY` | optional — omit to keep demo campaign output |
   | `OPENAI_MODEL` | optional, defaults to `gpt-5-mini` |

4. Deploy.

## 5. Wire up the Stripe webhook
1. Once deployed, note your production URL (e.g. `https://clientget.vercel.app`).
2. Stripe Dashboard → Developers → Webhooks → Add endpoint:
   - URL: `https://<your-domain>/api/webhook`
   - Events: `checkout.session.completed`, `customer.subscription.updated`,
     `customer.subscription.deleted`, `invoice.payment_failed`
3. Copy the signing secret it gives you into `STRIPE_WEBHOOK_SECRET` in
   Vercel's env vars, then redeploy (env var changes require a redeploy to
   take effect).

## 6. Test the full loop before going live
1. Visit your production URL, click a pricing plan → should redirect to
   `/signup?plan=...`.
2. Sign up → should auto-submit into Stripe Checkout.
3. Pay with a Stripe test card (`4242 4242 4242 4242`, any future expiry/CVC).
4. Confirm you land back on `/dashboard?paid=1`.
5. Check the `subscriptions` table in your DB — a row should exist with
   `status = 'active'` for your user.
6. Generate a campaign on `/dashboard` — should succeed and, if you're on
   Starter, decrement your remaining count (visible via a query against
   `usage_events`, no UI for this yet).
7. In Stripe, cancel the test subscription and confirm the webhook updates
   `status` in your DB (check Stripe Dashboard → Webhooks → your endpoint →
   recent deliveries for 200 responses).

## 7. Before real customers pay
Switch `STRIPE_SECRET_KEY` and the three price IDs from test mode to live
mode, and re-do step 5 for the live webhook endpoint (test and live mode have
separate webhook configurations in Stripe). Also see the "Before charging
real customers" section in `README.md` for remaining gaps (email
verification, password reset, terms/privacy pages).
