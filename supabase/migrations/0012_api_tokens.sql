-- Connection keys for coding agents (Claude, Cursor and others) using the
-- BreachFlag MCP server. Only a hash of each key is stored.
create table if not exists public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Coding agent',
  token_hash text not null unique,
  prefix text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists api_tokens_user_idx on public.api_tokens (user_id);
alter table public.api_tokens enable row level security;
create policy "Users can view their own connection keys"
  on public.api_tokens for select to authenticated
  using ((select auth.uid()) = user_id);
