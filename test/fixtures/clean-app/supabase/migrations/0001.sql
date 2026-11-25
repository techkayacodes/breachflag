create table public.profiles (id uuid primary key, email text);
alter table public.profiles enable row level security;
create policy "own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
