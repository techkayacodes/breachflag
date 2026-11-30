-- One Protection subscription can now cover several apps: the first app at
-- the full price and each extra app at a lower price, on one bill. So one
-- subscription can have several entitlement rows, one per app.

alter table public.entitlements drop constraint if exists entitlements_stripe_subscription_id_key;
create unique index if not exists entitlements_subscription_repo_idx
  on public.entitlements (stripe_subscription_id, repo);
