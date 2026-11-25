-- BreachFlag: initial schema
-- Run once in Supabase: SQL Editor > New query > paste this file > Run.
-- Row level security is on for every table, so a signed-in user can only
-- ever reach their own rows. The scan worker writes findings with the
-- secret key, which bypasses these rules on the server only.

-- One row per scan a user asks for.
create table public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  target_type text not null check (target_type in ('web', 'app_store', 'repo')),
  target text not null check (char_length(target) between 1 and 2048),
  level text not null default 'quick' check (level in ('quick', 'full')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed')),
  summary jsonb,
  share_token text unique,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index scans_user_id_created_at_idx
  on public.scans (user_id, created_at desc);

-- One row per issue found in a scan. check_id matches the baseline doc,
-- for example 'CKS-01'.
create table public.findings (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans (id) on delete cascade,
  check_id text not null,
  severity text not null check (severity in ('high', 'med', 'low')),
  title text not null,
  detail text,
  evidence jsonb,
  fix text,
  created_at timestamptz not null default now()
);

create index findings_scan_id_idx on public.findings (scan_id);

alter table public.scans enable row level security;
alter table public.findings enable row level security;

-- Scans: users can create, read and delete their own. Status changes come
-- from the server only, so there is no update policy.
create policy "Users can read their own scans"
  on public.scans for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own scans"
  on public.scans for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own scans"
  on public.scans for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Findings: read-only for the owner of the scan. Only the server writes them.
create policy "Users can read findings for their own scans"
  on public.findings for select
  to authenticated
  using (
    exists (
      select 1 from public.scans s
      where s.id = findings.scan_id
        and s.user_id = (select auth.uid())
    )
  );
