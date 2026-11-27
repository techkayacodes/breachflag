-- Where alerts go: browser and phone push, Slack, Discord and Telegram.
create table if not exists public.notification_channels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('push', 'slack', 'discord', 'telegram')),
  -- push: the browser subscription; slack/discord: the webhook URL; telegram: the chat id
  target jsonb not null,
  label text,
  created_at timestamptz not null default now(),
  last_error text
);
create index if not exists notification_channels_user_idx on public.notification_channels (user_id);
alter table public.notification_channels enable row level security;
create policy "Users can view their own alert channels"
  on public.notification_channels for select to authenticated
  using ((select auth.uid()) = user_id);

-- Per-user alert settings. The weekly email summary is off unless turned on.
create table if not exists public.notification_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  weekly_email boolean not null default false,
  last_weekly_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.notification_settings enable row level security;
create policy "Users can view their own alert settings"
  on public.notification_settings for select to authenticated
  using ((select auth.uid()) = user_id);

-- One-time codes that link a Telegram chat to an account.
create table if not exists public.telegram_links (
  code text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.telegram_links enable row level security;
