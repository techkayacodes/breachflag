import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import Stripe from "stripe";
import { githubLogin } from "./github/identity";
import { billingOn } from "./billing-mode";

export { billingOn };

// Pricing (28 Nov 2026): every account's first full scan is free. After that,
// one plan per app, "Protection": £4.99 a month or £49 a year ($5.99 / $59 and
// €5.99 / €59 outside the UK). It covers full scans, scans on every merge,
// daily checks, alerts, the fix prompt and MCP.
// Checkout builds the prices inline, so Stripe only needs STRIPE_SECRET_KEY and
// STRIPE_WEBHOOK_SECRET: no products or price IDs to set up. STRIPE_PRICE_MONTHLY
// and STRIPE_PRICE_YEARLY, if set, are used instead for pounds.
// Old one-off passes ("pass") and £9.99 subscriptions keep working until they end.

export const PASS_DAYS = 7;
const GRACE_MS = 24 * 3600 * 1000;

export const PLANS = {
  monthly: {
    name: "Monthly",
    per: "a month",
    interval: "month" as const,
    envPrice: "STRIPE_PRICE_MONTHLY",
    mode: "subscription" as const,
  },
  yearly: {
    name: "Yearly",
    per: "a year",
    interval: "year" as const,
    envPrice: "STRIPE_PRICE_YEARLY",
    mode: "subscription" as const,
  },
};
export type PlanId = keyof typeof PLANS;

// Rounded prices in each currency, in the smallest unit (pence or cents).
// UK visitors pay in pounds, the euro area in euros, everyone else in dollars.
export const PRICES = {
  gbp: { symbol: "£", monthly: 499, yearly: 4900 },
  usd: { symbol: "$", monthly: 599, yearly: 5900 },
  eur: { symbol: "€", monthly: 599, yearly: 5900 },
} as const;
export type Currency = keyof typeof PRICES;

const GBP_COUNTRIES = new Set(["GB", "IM", "JE", "GG"]);
const EUR_COUNTRIES = new Set([
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
  "AD", "MC", "SM", "VA", "ME", "XK",
]);

/** The currency for a visitor's country (a two-letter code). Pounds if unknown. */
export function currencyForCountry(country: string | null | undefined): Currency {
  const c = (country ?? "").toUpperCase();
  if (!c || GBP_COUNTRIES.has(c)) return "gbp";
  return EUR_COUNTRIES.has(c) ? "eur" : "usd";
}

/** A price for display, such as "£4.99" or "$59". */
export function priceLabel(plan: PlanId, currency: Currency): string {
  const minor = PRICES[currency][plan];
  const whole = minor % 100 === 0;
  return `${PRICES[currency].symbol}${whole ? minor / 100 : (minor / 100).toFixed(2)}`;
}
/** What an entitlement row records. Both plans are stored as "monthly" (any subscription); "pass" is legacy. */
export type EntitlementPlan = "pass" | "monthly";

let client: Stripe | undefined;
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key);
  return client;
}

/** The Checkout line item, in the customer's currency. A Stripe price ID from the environment is used for pounds if set. */
export function lineItem(plan: PlanId, currency: Currency = "gbp"): Stripe.Checkout.SessionCreateParams.LineItem {
  const p = PLANS[plan];
  const id = process.env[p.envPrice];
  if (id && currency === "gbp") return { price: id, quantity: 1 };
  return {
    quantity: 1,
    price_data: {
      currency,
      unit_amount: PRICES[currency][plan],
      recurring: { interval: p.interval },
      product_data: { name: "BreachFlag Protection", description: "Full scans, scans on every merge, daily checks and alerts for one app." },
      // Prices are shown including VAT.
      tax_behavior: "inclusive",
    },
  };
}

/**
 * The currency to charge: the one a returning customer already pays in (Stripe
 * keeps each customer to one currency), otherwise the visitor's country's.
 */
export async function checkoutCurrency(admin: SupabaseClient, userId: string, country: string | null): Promise<Currency> {
  const { data } = await admin.from("billing_customers").select("stripe_customer_id").eq("user_id", userId).maybeSingle();
  if (data?.stripe_customer_id) {
    try {
      const customer = await stripe().customers.retrieve(data.stripe_customer_id as string);
      const existing = !customer.deleted ? customer.currency : null;
      if (existing && existing in PRICES) return existing as Currency;
    } catch {
      // Fall back to the visitor's country.
    }
  }
  return currencyForCountry(country);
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
