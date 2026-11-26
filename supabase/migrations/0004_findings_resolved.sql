-- Lets people tick issues off their to-do list. Written only by the server
-- after it checks the finding belongs to the signed-in user.
alter table public.findings
  add column resolved_at timestamptz;
