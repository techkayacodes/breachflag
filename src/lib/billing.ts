import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import Stripe from "stripe";
import { githubLogin } from "./github/identity";
import { billingOn } from "./billing-mode";

export { billingOn };

// Pricing (28 Nov 2026): every account's first full scan is free. After that,
// one plan per app, "Protection": £4.99 a month or £49 a year. It covers full
// scans, scans on every push, daily checks, alerts, the fix prompt and MCP.
// Checkout builds the prices inline, so Stripe only needs STRIPE_SECRET_KEY and
// STRIPE_WEBHOOK_SECRET: no products or price IDs to set up. STRIPE_PRICE_MONTHLY
// and STRIPE_PRICE_YEARLY, if set, are used instead.
// Old one-off passes ("pass") and £9.99 subscriptions keep working until they end.

export const PASS_DAYS = 7;
const GRACE_MS = 24 * 3600 * 1000;

export const PLANS = {
  monthly: {
    name: "Monthly",
    price: "£4.99",
    per: "a month",
    pence: 499,
    interval: "month" as const,
    envPrice: "STRIPE_PRICE_MONTHLY",
    mode: "subscription" as const,
  },
  yearly: {
    name: "Yearly",
    price: "£49",
    per: "a year",
    pence: 4900,
    interval: "year" as const,
    envPrice: "STRIPE_PRICE_YEARLY",
    mode: "subscription" as const,
  },
};
export type PlanId = keyof typeof PLANS;
/** What an entitlement row records. Both plans are stored as "monthly" (any subscription); "pass" is legacy. */
export type EntitlementPlan = "pass" | "monthly";

let client: Stripe | undefined;
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key);
  return client;
}

/** The Checkout line item: a Stripe price ID from the environment if one is set, otherwise built inline. */
export function lineItem(plan: PlanId): Stripe.Checkout.SessionCreateParams.LineItem {
  const p = PLANS[plan];
  const id = process.env[p.envPrice];
  if (id) return { price: id, quantity: 1 };
  return {
    quantity: 1,
    price_data: {
      currency: "gbp",
      unit_amount: p.pence,
      recurring: { interval: p.interval },
      product_data: { name: "BreachFlag Protection", description: "Full scans, scans on every push, daily checks and alerts for one app." },
      // Prices are shown including VAT.
      tax_behavior: "inclusive",
    },
  };
}

/** True if the user has never had a full scan, so their first one is free. Failed scans don't count. */
export async function firstScanFree(db: SupabaseClient, userId: string): Promise<boolean> {
  const { count } = await db
    .from("scans")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .neq("status", "failed");
  return (count ?? 0) === 0;
}

/** GitHub usernames that never pay (the owner's own testing). */
export function isFreeAccount(user: User): boolean {
  const login = githubLogin(user)?.toLowerCase();
  const list = (process.env.FREE_GITHUB_LOGINS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return Boolean(login && list.includes(login));
}

export type Entitlement = { plan: EntitlementPlan; paid_until: string; status: string };

/** The best current entitlement for an app, if any. */
export async function activeEntitlement(db: SupabaseClient, userId: string, repo: string): Promise<Entitlement | null> {
  // Billing off: every app is treated as on the monthly plan.
  if (!billingOn()) return { plan: "monthly", paid_until: "9999-12-31T00:00:00.000Z", status: "active" };
  const { data } = await db
    .from("entitlements")
    .select("plan, paid_until, status")
    .eq("user_id", userId)
    .eq("repo", repo)
    .gt("paid_until", new Date().toISOString())
    .order("paid_until", { ascending: false });
  const list = (data ?? []) as Entitlement[];
  return list.find((e) => e.plan === "monthly" && e.status !== "canceled") ?? list.find((e) => e.status !== "canceled") ?? null;
}

export async function canScan(db: SupabaseClient, user: User, repo: string): Promise<boolean> {
  return (
    !billingOn() ||
    isFreeAccount(user) ||
    (await activeEntitlement(db, user.id, repo)) !== null ||
    (await firstScanFree(db, user.id))
  );
}

/** Finds or creates the user's Stripe customer. */
export async function customerFor(admin: SupabaseClient, user: User): Promise<string> {
  const { data } = await admin.from("billing_customers").select("stripe_customer_id").eq("user_id", user.id).maybeSingle();
  if (data?.stripe_customer_id) return data.stripe_customer_id as string;
  const customer = await stripe().customers.create({
    email: user.email ?? undefined,
    metadata: { user_id: user.id, github: githubLogin(user) ?? "" },
  });
  await admin.from("billing_customers").upsert({ user_id: user.id, stripe_customer_id: customer.id });
  return customer.id;
}

function periodEnd(sub: Stripe.Subscription): Date {
  const ends = sub.items.data.map((i) => i.current_period_end).filter(Boolean);
  const end = ends.length ? Math.max(...ends) : Math.floor(Date.now() / 1000);
  return new Date(end * 1000 + GRACE_MS);
}

/** Records what a completed Checkout session paid for. Safe to call twice. */
export async function grantFromSession(admin: SupabaseClient, session: Stripe.Checkout.Session): Promise<void> {
  const userId = session.metadata?.user_id;
  const repo = session.metadata?.repo;
  const plan = session.metadata?.plan;
  if (!userId || !repo || !plan || session.status !== "complete") return;

  if (session.mode === "payment") {
    if (session.payment_status !== "paid") return;
    await admin.from("entitlements").upsert(
      {
        user_id: userId,
        repo,
        plan: "pass",
        status: "active",
        paid_until: new Date(Date.now() + PASS_DAYS * 24 * 3600 * 1000).toISOString(),
        stripe_session_id: session.id,
      },
      { onConflict: "stripe_session_id", ignoreDuplicates: true },
    );
    return;
  }

  const subId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  if (!subId) return;
  const sub = await stripe().subscriptions.retrieve(subId);
  await admin.from("entitlements").upsert(
    {
      user_id: userId,
      repo,
      plan: "monthly",
      status: sub.status,
      paid_until: periodEnd(sub).toISOString(),
      stripe_session_id: session.id,
      stripe_subscription_id: sub.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "stripe_subscription_id" },
  );
}

/** Keeps a monthly entitlement in step with Stripe (renewals, cancellations, failed payments). */
export async function syncSubscription(admin: SupabaseClient, sub: Stripe.Subscription): Promise<void> {
  const ended = sub.status === "canceled" || sub.status === "incomplete_expired" || sub.status === "unpaid";
  await admin
    .from("entitlements")
    .update({
      status: sub.status,
      paid_until: ended ? new Date().toISOString() : periodEnd(sub).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("stripe_subscription_id", sub.id);
}
