-- "Fix everything we can": the website queues a job, the scan server opens
-- a pull request. Users can read their own jobs; only the server writes.

create table public.fix_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scan_id uuid not null references public.scans (id) on delete cascade,
  repo text not null,
  installation_id bigint references public.github_installations (id) on delete set null,
  status text not null default 'queued' check (status in ('queued', 'running', 'done', 'nothing', 'failed')),
  pr_url text,
  summary jsonb,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);

create index fix_jobs_queued_idx on public.fix_jobs (created_at) where status = 'queued';
create index fix_jobs_scan_idx on public.fix_jobs (scan_id);

alter table public.fix_jobs enable row level security;

create policy "Users can view their own fix jobs"
  on public.fix_jobs for select
  to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.claim_next_fix_job()
returns setof public.fix_jobs
language sql
security definer
set search_path = ''
as $$
  update public.fix_jobs
     set status = 'running', started_at = now()
   where id = (
     select id from public.fix_jobs
      where status = 'queued'
      order by created_at
      for update skip locked
      limit 1
   )
  returning *;
$$;

revoke execute on function public.claim_next_fix_job() from public, anon, authenticated;
grant execute on function public.claim_next_fix_job() to service_role;
