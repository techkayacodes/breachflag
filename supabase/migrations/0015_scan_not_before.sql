-- Scans triggered by merges wait a few minutes before starting, so a burst
-- of merges becomes one scan. The scan server only claims scans whose
-- not_before time has passed.

alter table public.scans add column if not exists not_before timestamptz;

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
        and (not_before is null or not_before <= now())
      order by created_at
      for update skip locked
      limit 1
   )
  returning *;
$$;

revoke execute on function public.claim_next_scan() from public, anon, authenticated;
grant execute on function public.claim_next_scan() to service_role;
