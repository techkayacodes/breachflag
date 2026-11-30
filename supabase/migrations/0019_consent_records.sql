-- Records when a customer agreed to start Protection straight away (and gave
-- up the usual wait before an online service starts), and which version of
-- the terms they agreed to. One record per protected app.

alter table public.entitlements add column if not exists consent_at timestamptz;
alter table public.entitlements add column if not exists terms_version text;
