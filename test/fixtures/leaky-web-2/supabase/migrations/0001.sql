create table public.posts (id uuid primary key, body text);
alter table public.posts enable row level security;
insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true);
