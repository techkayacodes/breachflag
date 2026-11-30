-- Counting helper for BreachFlag's own stats page (/admin). Server only.
-- For each app (an account's repository): the checks that found something
-- in full scans between two times. Only check IDs: no titles, code or data.

create or replace function public.admin_app_checks(since timestamptz, until timestamptz)
returns table (user_id uuid, target text, check_ids text[])
language sql
security definer
set search_path = ''
as $$
  select s.user_id, s.target, array_agg(distinct f.check_id)
    from public.findings f
    join public.scans s on s.id = f.scan_id
   where s.status = 'done' and s.created_at >= since and s.created_at < until
   group by s.user_id, s.target;
$$;

revoke execute on function public.admin_app_checks(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_app_checks(timestamptz, timestamptz) to service_role;
