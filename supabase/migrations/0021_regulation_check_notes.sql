-- Keep the fact checker's claim-by-claim notes on each rule change, so a
-- held item shows exactly which claims weren't backed by the sources.
alter table public.regulation_updates add column if not exists check_notes jsonb;
