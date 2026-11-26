-- Scan queue. The website adds scans; the scan server on Railway claims and
-- runs them. Only the server can create scans now, after checking the user
-- owns the GitHub connection and the repository.

drop policy if exists "Users can create their own scans" on public.scans;

alter table public.scans
  add column started_at timestamptz;

create index scans_queued_idx on public.scans (created_at) where status = 'queued';

-- Hands the oldest queued scan to exactly one scan server, even if several run.
create or replace function public.claim_next_scan()
returns setof public.scans
language sql
security definer
set search_path = ''
as $$
  update public.scans
     set status = 'running', started_at = now()
   where id = (
     select id from public.scans
      where status = 'queued'
      order by created_at
      for update skip locked
      limit 1
   )
  returning *;
$$;

revoke execute on function public.claim_next_scan() from public, anon, authenticated;
grant execute on function public.claim_next_scan() to service_role;
