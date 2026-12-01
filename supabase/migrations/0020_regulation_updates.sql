-- Rule changes feed: law, regulator and app store changes that matter to
-- people building software. Written by the scan server once a day from
-- trusted sources, and only published when at least two independent
-- sources back it up (see worker/regulations.ts).

create table if not exists public.regulation_updates (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(slug) between 1 and 120),
  title text not null check (char_length(title) between 1 and 160),
  summary text not null check (char_length(summary) between 1 and 600),
  region text not null default 'Global' check (char_length(region) between 1 and 40),
  -- Check ID prefixes (areas) this change relates to, e.g. {PRV,CKS}.
  areas text[] not null default '{}',
  -- [{ "title": "...", "url": "https://...", "publisher": "FTC", "official": true }]
  sources jsonb not null default '[]'::jsonb,
  published_on date not null default current_date,
  effective_on date,
  -- 'published' is public. 'held' failed the cross-check and is never shown.
  status text not null default 'held' check (status in ('published', 'held')),
  held_reason text,
  created_at timestamptz not null default now()
);

create index if not exists regulation_updates_published_idx
  on public.regulation_updates (published_on desc)
  where status = 'published';

alter table public.regulation_updates enable row level security;

-- Anyone (signed in or not) can read published items. Only the server writes.
drop policy if exists "published rule changes are public" on public.regulation_updates;
create policy "published rule changes are public"
  on public.regulation_updates for select
  to anon, authenticated
  using (status = 'published');

-- One row per daily run, so the scan server only runs the job once a day.
create table if not exists public.regulation_runs (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  items_seen int not null default 0,
  published int not null default 0,
  held int not null default 0,
  note text
);

alter table public.regulation_runs enable row level security;
-- No policies: server only.
