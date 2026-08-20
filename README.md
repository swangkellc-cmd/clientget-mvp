# CLIENTGET MVP

CLIENTGET turns a local service business profile into a ready-to-use 7-day client acquisition campaign.

## MVP screens
1. Landing page: value proposition, audience, feature blocks, pricing.
2. Campaign Builder: business/service, city, services, price, ideal customer, tone, differentiator, weekly goal.
3. Results: offer, 7-day action plan, channel-ready posts/ads, outreach, follow-ups, booking script, metrics.
4. Stripe Checkout: Starter / Business / Agency subscriptions.

## Pricing
- Starter — $19/mo — 10 campaigns/month
- Business — $39/mo — unlimited campaigns + saved brand profile
- Agency — $79/mo — up to 10 client brands

These are launch prices, not revenue forecasts.

## Data model
Postgres (Supabase, Neon, or any Postgres host). Schema lives in `db/schema.sql`:

users(id, email, password_hash, created_at)
brands(id, user_id, business_name, city, services, price_range, ideal_customer, tone, differentiator, created_at)
campaigns(id, user_id, brand_id, goal, prompt_version, output_json, created_at)
subscriptions(id, user_id, stripe_customer_id, stripe_subscription_id, plan, status, current_period_end, created_at, updated_at)
usage_events(id, user_id, event_type, units, created_at)

Apply it with `npm run migrate` (reads `DATABASE_URL` from `.env.local`), or paste
the contents of `db/schema.sql` into the Supabase SQL editor.

## Two modes: demo vs. full product
- **No `DATABASE_URL` set** — original no-database demo mode. `/dashboard` and
  `/api/generate` are open with no login and no plan limits, so the product can
  be previewed instantly. This is the default in `.env.example`.
- **`DATABASE_URL` set** — full mode. `/dashboard` and `/api/generate` require a
  logged-in user (enforced in `middleware.js`), Starter accounts are capped at
  10 campaigns/month (`lib/entitlements.js`), and checkout requires an account
  so the Stripe webhook can attribute the subscription to a user.

## Auth
Email/password accounts (`app/signup`, `app/login`, `app/api/auth/*`).
Passwords are hashed with bcrypt; sessions are signed JWTs (`jose`) in an
HttpOnly cookie, verified in `middleware.js` before any protected route runs.
There's no email verification or password reset flow yet — add those before
relying on this for real accounts.

## Run locally
```bash
cp .env.example .env.local
npm install
npm run dev
```
Without an OpenAI key, the campaign builder intentionally returns a working demo campaign so the product can be previewed immediately. Without a `DATABASE_URL`, everything runs in open demo mode (see above).

To run in full mode locally: set `DATABASE_URL` and `SESSION_SECRET` in `.env.local`, then `npm run migrate`.

## OpenAI
The server route uses the Responses API over HTTPS. Keep OPENAI_API_KEY server-side only.

## Stripe setup
Create three recurring monthly Prices in Stripe and copy their `price_...` IDs into the env vars. The app creates hosted Checkout Sessions in subscription mode. Once `DATABASE_URL` is set, checkout requires the visitor to sign up/log in first, and the session is tagged with their user id (`client_reference_id` + `metadata.userId`) so the webhook can attribute it.

A webhook endpoint lives at `POST /api/webhook` and verifies Stripe's signature
(`STRIPE_WEBHOOK_SECRET`) before touching the database. It handles
`checkout.session.completed` (creates the subscription row),
`customer.subscription.updated/deleted` (keeps status/period in sync), and
`invoice.payment_failed` (marks the subscription `past_due`). Production access
comes from this verified webhook state — never from the client-side `?paid=1`
success-page param, which is purely cosmetic.

In the Stripe Dashboard: Developers → Webhooks → Add endpoint → point it at
`https://<your-domain>/api/webhook`, select the four events above, and copy the
signing secret into `STRIPE_WEBHOOK_SECRET`.

## Rate limiting
`/api/generate` has a basic in-memory per-IP rate limit (10 requests/minute)
so it can't be used as an unlimited proxy to the OpenAI API. This resets on
server restart and doesn't share state across multiple server instances —
replace with Redis/Upstash or similar before scaling past a single instance.

## Deploy
See `DEPLOY.md` for a step-by-step Vercel checklist.

## Before charging real customers
Remaining gaps: email verification, password reset, privacy/terms pages,
durable (non-in-memory) rate limiting, logging/analytics, and a brand-count
check for the Agency plan's "10 client brands" limit (only campaign volume is
metered today).

## Product position
Headline: **Get customers. Not more copy.**
Promise: **Tell us what you do. We build the marketing that gets you clients.**
Primary audience: local service businesses that need bookings, not marketing theory.
