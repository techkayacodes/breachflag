-- Payments. One Stripe customer per user, and one entitlement per paid app:
-- a 7-day pass (one-off) or a monthly subscription. Server writes only.

create table public.billing_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique,
  created_at timestamptz not null default now()
);

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  repo text not null,
  plan text not null check (plan in ('pass', 'monthly')),
  status text not null default 'active',
  paid_until timestamptz not null,
  stripe_session_id text unique,
  stripe_subscription_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index entitlements_user_repo_idx on public.entitlements (user_id, repo);

alter table public.billing_customers enable row level security;
alter table public.entitlements enable row level security;

create policy "Users can view their own billing customer"
  on public.billing_customers for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can view their own entitlements"
  on public.entitlements for select to authenticated
  using ((select auth.uid()) = user_id);
