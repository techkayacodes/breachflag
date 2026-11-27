create table public.notes (id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id), body text);
create table public.profiles (id uuid primary key references auth.users(id), name text);
create table public.products (id uuid primary key, title text);
create table public.posts (id uuid primary key, user_id uuid, body text);
alter table public.posts enable row level security;
