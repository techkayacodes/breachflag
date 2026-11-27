-- Optional read-only connections to the services an app runs on (Supabase,
-- Stripe). The key is encrypted with CONNECTIONS_ENCRYPTION_KEY before it
-- is stored, and is never sent back to the browser.
create table if not exists public.provider_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  repo text not null,
  provider text not null check (provider in ('supabase', 'stripe')),
  secret_enc text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  last_checked_at timestamptz,
  last_error text,
  unique (user_id, repo, provider)
);
alter table public.provider_connections enable row level security;
-- No select policy for users: the dashboard reads through the server, which
-- never returns secret_enc.
