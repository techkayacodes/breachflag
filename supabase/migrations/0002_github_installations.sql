-- GitHub App installations: which GitHub account each BreachFlag user connected.
-- Rows are written only by the server (secret key) after checking ownership,
-- so users get read access to their own rows and nothing else.

create table public.github_installations (
  id bigint primary key,                       -- GitHub installation ID
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id bigint not null,                  -- GitHub user or organisation ID
  account_login text not null,
  account_type text not null check (account_type in ('User', 'Organization')),
  suspended_at timestamptz,
  created_at timestamptz not null default now()
);

create index github_installations_user_id_idx on public.github_installations (user_id);

alter table public.github_installations enable row level security;

create policy "Users can view their own GitHub connections"
  on public.github_installations for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Link scans to the installation and commit they came from.
alter table public.scans
  add column installation_id bigint references public.github_installations (id) on delete set null,
  add column commit_sha text;
