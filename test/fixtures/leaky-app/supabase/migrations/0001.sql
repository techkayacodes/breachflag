create table public.profiles (id uuid primary key, email text);
create table public.notes (id uuid primary key, body text);
alter table public.notes enable row level security;
create policy "anyone" on public.notes for select using (true);
