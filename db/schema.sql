-- CLIENTGET schema. Works on Postgres (Supabase, Neon, or plain Postgres).
-- Run once against a fresh database: psql "$DATABASE_URL" -f db/schema.sql
-- (or paste into the Supabase SQL editor).

create extension if not exists "pgcrypto"; -- for gen_random_uuid()

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists brands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  business_name text not null,
  city text not null,
  services text not null,
  price_range text,
  ideal_customer text,
  tone text,
  differentiator text,
  created_at timestamptz not null default now()
);

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  brand_id uuid references brands(id) on delete set null,
  goal text,
  prompt_version text,
  output_json jsonb,
  created_at timestamptz not null default now()
);

create table if not exists subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  plan text not null check (plan in ('starter','business','agency')),
  status text not null default 'incomplete',
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  event_type text not null,
  units integer not null default 1,
  created_at timestamptz not null default now()
);

create index if not exists idx_brands_user on brands(user_id);
create index if not exists idx_campaigns_user on campaigns(user_id);
create index if not exists idx_subscriptions_user on subscriptions(user_id);
create index if not exists idx_subscriptions_stripe_customer on subscriptions(stripe_customer_id);
create index if not exists idx_usage_events_user_type_created on usage_events(user_id, event_type, created_at);
