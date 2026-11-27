-- Live progress for a running scan: a list of steps the worker updates as it goes.
-- Each step: {"label": text, "status": "running"|"done"|"skipped", "detail": text, "found": int}
alter table public.scans add column if not exists progress jsonb not null default '[]'::jsonb;
