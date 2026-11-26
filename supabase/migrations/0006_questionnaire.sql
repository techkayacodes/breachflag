-- Owner questionnaire answers per app, and where each finding came from.

create table public.app_answers (
  user_id uuid not null references auth.users (id) on delete cascade,
  repo text not null,
  answers jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, repo)
);

alter table public.app_answers enable row level security;

create policy "Users can view their own answers"
  on public.app_answers for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 'code', 'live' or 'questions'
alter table public.findings
  add column source text not null default 'code';
