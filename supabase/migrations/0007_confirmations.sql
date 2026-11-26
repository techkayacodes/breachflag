-- "To confirm" checklist answers per app: { "PRV-02": "ok" | "issue" }.
alter table public.app_answers
  add column confirmations jsonb not null default '{}'::jsonb;
