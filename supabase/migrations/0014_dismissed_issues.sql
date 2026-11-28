-- Issues someone marked "Not relevant" for an app. Kept per app, check and
-- file, so the same issue stays dismissed on later scans. Written only by the
-- server after it checks the app belongs to the signed-in user.
create table if not exists public.dismissed_issues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  repo text not null,
  check_id text not null,
  file text not null default '',
  reason text,
  created_at timestamptz not null default now(),
  unique (user_id, repo, check_id, file)
);

alter table public.dismissed_issues enable row level security;

create policy "Users can view their own dismissed issues"
  on public.dismissed_issues for select to authenticated
  using ((select auth.uid()) = user_id);
