-- Anonymous counts from the free `npx breachflag` CLI, for BreachFlag's own
-- statistics. No code, file names, repository names or IP addresses: just
-- the version, how many issues of each severity, which checks found
-- something, and which AI builder the app seems to be made with.
-- Written only by the server (service role); nobody can read it from the app.

create table if not exists public.cli_scans (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  version text not null,
  high int not null default 0,
  med int not null default 0,
  low int not null default 0,
  check_ids text[] not null default '{}',
  builders text[] not null default '{}',
  agent boolean not null default false,
  ci boolean not null default false
);

create index if not exists cli_scans_created_at_idx on public.cli_scans (created_at);

alter table public.cli_scans enable row level security;
