-- Customer view: owner accounts can switch off their free access and go
-- through billing exactly like a customer, using Stripe's test mode (test
-- cards, no real money). Test purchases are marked so they never count as
-- real customers or revenue.
alter table public.entitlements add column if not exists livemode boolean not null default true;
alter table public.billing_customers add column if not exists stripe_test_customer_id text;
-- A customer can exist in test mode only, so the live ID is optional.
alter table public.billing_customers alter column stripe_customer_id drop not null;
