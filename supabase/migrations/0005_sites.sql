-- Live sites linked to an app (repository), and proof the user controls them.
-- Written only by the server; users can read their own rows.

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  repo text not null,
  url text not null check (char_length(url) between 8 and 2048),
  token text not null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, repo)
);

alter table public.sites enable row level security;

create policy "Users can view their own sites"
  on public.sites for select
  to authenticated
  using ((select auth.uid()) = user_id);

alter table public.scans
  add column site_url text;
