import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import Stripe from "stripe";
import { githubLogin } from "./github/identity";
import { billingOn } from "./billing-mode";
import { BUSINESS } from "./business";

export { billingOn };

// Pricing (1 Dec 2026): the npx breachflag code check is free. Full scans need
// "Monitoring", one subscription per customer covering the apps they choose:
// the first app £4.99 a month (£49 a year), each extra app £3.99 (£39), with
// rounded prices in US, Australian and Canadian dollars and euros. It covers full scans, scans on every
// merge, daily checks, alerts, the fix prompt and MCP.
// The subscription has two items: "first app" (always 1) and "extra apps"
// (one per extra app). Adding or removing an app changes the extra apps
// quantity, prorated onto the next bill. Stripe prices are created on first
// use and found again by lookup key, so Stripe only needs STRIPE_SECRET_KEY and
// STRIPE_WEBHOOK_SECRET.
// Older per-app subscriptions, one-off passes ("pass") and £9.99 subscriptions
// keep working until they end.

export const PASS_DAYS = 7;
const GRACE_MS = 24 * 3600 * 1000;

export {
  PLANS,
  PRICES,
  CURRENCIES,
  CURRENCY_COOKIE,
  isCurrency,
  currencyForCountry,
  visitorCurrency,
  priceLabel,
} from "./prices";
export type { PlanId, Currency, Seat } from "./prices";
import { PLANS, PRICES, visitorCurrency, type PlanId, type Currency, type Seat } from "./prices";

/** What an entitlement row records. Subscriptions are stored as "monthly" (monthly or yearly); "pass" is legacy. */
export type EntitlementPlan = "pass" | "monthly";

let client: Stripe | undefined;
let testClient: Stripe | undefined;
let stub: Stripe | undefined;
/** Tests only: use a stand-in Stripe client. */
export function setStripeClient(c: Stripe | undefined): void {
  stub = c;
}

/**
 * The Stripe client. `test` uses Stripe's test mode (STRIPE_TEST_SECRET_KEY),
 * for the owner's customer view: test cards, no real money.
 */
export function stripe(test = false): Stripe {
  if (stub) return stub;
  if (test) {
    const key = process.env.STRIPE_TEST_SECRET_KEY;
    if (!key) throw new Error("STRIPE_TEST_SECRET_KEY is not set");
    testClient ??= new Stripe(key);
    return testClient;
  }
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key);
  return client;
}

export const LOOKUP_PREFIX = "breachflag_protection";
/** The Stripe lookup key for a price, such as breachflag_protection_extra_monthly_gbp. */
export function lookupKey(seat: Seat, plan: PlanId, currency: Currency): string {
  return `${LOOKUP_PREFIX}_${seat}_${plan}_${currency}`;
}

const priceIds = new Map<string, string>();
/** The Stripe price ID for a seat, plan and currency, created the first time it's needed. */
export async function stripePrice(seat: Seat, plan: PlanId, currency: Currency, test = false): Promise<string> {
  const key = lookupKey(seat, plan, currency);
  const cacheKey = `${test ? "test" : "live"}:${key}`;
  const cached = priceIds.get(cacheKey);
  if (cached) return cached;
  const found = await stripe(test).prices.list({ lookup_keys: [key], active: true, limit: 1 });
  const price =
    found.data[0] ??
    (await stripe(test).prices.create({
      currency,
      unit_amount: PRICES[currency][seat][plan],
      recurring: { interval: PLANS[plan].interval },
      // Prices are shown including VAT.
      tax_behavior: "inclusive",
      lookup_key: key,
      product_data: { name: seat === "first" ? "BreachFlag Monitoring" : "BreachFlag Monitoring: extra app" },
    }));
  priceIds.set(cacheKey, price.id);
  return price.id;
}

/** Which seat a Stripe price is, from its lookup key. */
export function seatOf(price: Stripe.Price): Seat | null {
  const m = price.lookup_key?.match(new RegExp(`^${LOOKUP_PREFIX}_(first|extra)_`));
  return (m?.[1] as Seat | undefined) ?? null;
}

/**
 * The currency to charge: the one a returning customer already pays in (Stripe
 * keeps each customer to one currency), otherwise the visitor's country's.
 */
export async function checkoutCurrency(
  admin: SupabaseClient,
  userId: string,
  country: string | null,
  chosen?: string | null,
  test = false,
): Promise<Currency> {
  const id = await savedCustomerId(admin, userId, test);
  if (id) {
    try {
      const customer = await stripe(test).customers.retrieve(id);
      const existing = !customer.deleted ? customer.currency : null;
      if (existing && existing in PRICES) return existing as Currency;
    } catch {
      // Fall back to the visitor's country.
    }
  }
  return visitorCurrency(country, chosen);
}

/** GitHub usernames that never pay (the owner's own testing). */
export function isFreeAccount(user: User): boolean {
  const login = githubLogin(user)?.toLowerCase();
  const list = (process.env.FREE_GITHUB_LOGINS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return Boolean(login && list.includes(login));
}

export type Entitlement = { plan: EntitlementPlan; paid_until: string; status: string };

/**
 * The best current entitlement for an app, if any. `test` (customer view)
 * only counts test-mode purchases; otherwise any purchase counts (only the
 * owner ever has test ones).
 */
export async function activeEntitlement(db: SupabaseClient, userId: string, repo: string, test = false): Promise<Entitlement | null> {
  // Billing off: every app is treated as on the monthly plan.
  if (!billingOn() && !test) return { plan: "monthly", paid_until: "9999-12-31T00:00:00.000Z", status: "active" };
  let query = db
    .from("entitlements")
    .select("plan, paid_until, status")
    .eq("user_id", userId)
    .eq("repo", repo)
    .gt("paid_until", new Date().toISOString());
  if (test) query = query.eq("livemode", false);
  const { data } = await query.order("paid_until", { ascending: false });
  const list = (data ?? []) as Entitlement[];
  return list.find((e) => e.plan === "monthly" && e.status !== "canceled") ?? list.find((e) => e.status !== "canceled") ?? null;
}

/** In customer view the owner's free access is switched off, so they're treated like anyone else. */
export async function canScan(db: SupabaseClient, user: User, repo: string, test = false): Promise<boolean> {
  if (test) return (await activeEntitlement(db, user.id, repo, true)) !== null;
  return !billingOn() || isFreeAccount(user) || (await activeEntitlement(db, user.id, repo)) !== null;
}

async function savedCustomerId(admin: SupabaseClient, userId: string, test: boolean): Promise<string | null> {
  const { data } = await admin.from("billing_customers").select(test ? "stripe_test_customer_id" : "stripe_customer_id").eq("user_id", userId).maybeSingle();
  const row = data as Record<string, string | null> | null;
  return (test ? row?.stripe_test_customer_id : row?.stripe_customer_id) ?? null;
}

/** Finds or creates the user's Stripe customer (a separate one in test mode). */
export async function customerFor(admin: SupabaseClient, user: User, test = false): Promise<string> {
  const saved = await savedCustomerId(admin, user.id, test);
  if (saved) return saved;
  const customer = await stripe(test).customers.create({
    email: user.email ?? undefined,
    metadata: { user_id: user.id, github: githubLogin(user) ?? "" },
  });
  if (test) {
    const { data } = await admin.from("billing_customers").select("user_id").eq("user_id", user.id).maybeSingle();
    if (data) await admin.from("billing_customers").update({ stripe_test_customer_id: customer.id }).eq("user_id", user.id);
    else await admin.from("billing_customers").insert({ user_id: user.id, stripe_test_customer_id: customer.id });
  } else {
    await admin.from("billing_customers").upsert({ user_id: user.id, stripe_customer_id: customer.id }, { onConflict: "user_id" });
  }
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

  const test = session.livemode === false;
  if (session.mode === "payment") {
    if (session.payment_status !== "paid") return;
    await admin.from("entitlements").upsert(
      {
        user_id: userId,
        repo,
        livemode: !test,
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
  const sub = await stripe(test).subscriptions.retrieve(subId);
  await admin.from("entitlements").upsert(
    {
      user_id: userId,
      repo,
      livemode: !test,
      plan: "monthly",
      status: sub.status,
      paid_until: periodEnd(sub).toISOString(),
      stripe_session_id: session.id,
      stripe_subscription_id: sub.id,
      updated_at: new Date().toISOString(),
      ...(session.consent?.terms_of_service === "accepted"
        ? { consent_at: new Date(session.created * 1000).toISOString(), terms_version: BUSINESS.termsVersion }
        : {}),
    },
    { onConflict: "stripe_subscription_id,repo" },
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

// ---------------------------------------------------------------------------
// One subscription, several apps.

export type Bundle = {
  sub: Stripe.Subscription;
  plan: PlanId;
  currency: Currency;
  /** The apps it covers. */
  repos: string[];
  /** A Stripe test-mode subscription (customer view). */
  test?: boolean;
  extraItem?: Stripe.SubscriptionItem;
};

const LIVE_STATUSES = new Set(["active", "trialing", "past_due"]);

/** Reads a subscription as a Monitoring bundle, or null if it's an older per-app one or has ended. */
export function asBundle(sub: Stripe.Subscription, repos: string[]): Bundle | null {
  if (sub.metadata?.kind !== "bundle" || !LIVE_STATUSES.has(sub.status) || sub.cancel_at_period_end) return null;
  const first = sub.items.data.find((i) => seatOf(i.price) === "first");
  if (!first) return null;
  const currency = sub.currency as Currency;
  if (!(currency in PRICES)) return null;
  return {
    sub,
    plan: first.price.recurring?.interval === "year" ? "yearly" : "monthly",
    currency,
    repos,
    extraItem: sub.items.data.find((i) => seatOf(i.price) === "extra"),
  };
}

/** The user's live Monitoring subscription, if they have one. */
export async function protectionBundle(admin: SupabaseClient, userId: string, test = false): Promise<Bundle | null> {
  const { data } = await admin
    .from("entitlements")
    .select("repo, stripe_subscription_id")
    .eq("user_id", userId)
    .eq("livemode", !test)
    .not("stripe_subscription_id", "is", null)
    .gt("paid_until", new Date().toISOString());
  const bySub = new Map<string, string[]>();
  for (const r of data ?? []) bySub.set(r.stripe_subscription_id as string, [...(bySub.get(r.stripe_subscription_id as string) ?? []), r.repo as string]);
  for (const [id, repos] of bySub) {
    const sub = await stripe(test).subscriptions.retrieve(id).catch(() => null);
    const bundle = sub && asBundle(sub, repos);
    if (bundle) return { ...bundle, test };
  }
  return null;
}

/** The extra apps quantity a bundle should have for this many apps. */
export function extraQuantity(apps: number): number {
  return Math.max(0, apps - 1);
}

/**
 * Adds an app to the user's Monitoring subscription. The part of the extra-app
 * price for the rest of the billing period is invoiced straight away, so
 * Stripe sends a receipt; if the payment fails, nothing changes. `consentAt` is
 * when the customer ticked the box to start straight away.
 */
export async function addAppToBundle(admin: SupabaseClient, userId: string, bundle: Bundle, repo: string, consentAt: Date): Promise<void> {
  if (bundle.repos.includes(repo)) return;
  const quantity = extraQuantity(bundle.repos.length + 1);
  const charge = { proration_behavior: "always_invoice" as const, payment_behavior: "error_if_incomplete" as const };
  const test = Boolean(bundle.test);
  if (bundle.extraItem) {
    await stripe(test).subscriptionItems.update(bundle.extraItem.id, { quantity, ...charge });
  } else {
    await stripe(test).subscriptionItems.create({
      subscription: bundle.sub.id,
      price: await stripePrice("extra", bundle.plan, bundle.currency, test),
      quantity,
      ...charge,
    });
  }
  const sub = await stripe(test).subscriptions.retrieve(bundle.sub.id);
  await admin.from("entitlements").upsert(
    {
      user_id: userId,
      repo,
      livemode: !test,
      plan: "monthly",
      status: sub.status,
      paid_until: periodEnd(sub).toISOString(),
      stripe_subscription_id: sub.id,
      consent_at: consentAt.toISOString(),
      terms_version: BUSINESS.termsVersion,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "stripe_subscription_id,repo" },
  );
}

/** The confirmation email for an app added to Monitoring: what, how much, renewal, cancelling. */
export function addedAppEmail(o: { repo: string; bundle: Bundle; appsAfter: number; site: string }): { subject: string; text: string } {
  const name = o.repo.split("/")[1] ?? o.repo;
  const per = o.bundle.plan === "yearly" ? "a year" : "a month";
  const first = PRICES[o.bundle.currency].first[o.bundle.plan];
  const extra = PRICES[o.bundle.currency].extra[o.bundle.plan];
  const total = first + extra * extraQuantity(o.appsAfter);
  const money = (minor: number) => `${PRICES[o.bundle.currency].symbol}${(minor / 100).toFixed(minor % 100 ? 2 : 0)}`;
  return {
    subject: `${name} is now monitored by BreachFlag`,
    text: [
      `You've added ${name} to your BreachFlag Monitoring.`,
      "",
      `What you get: full scans of ${name}, automatic scans when your code changes, daily checks and alerts.`,
      `Price: ${money(extra)} ${per} for this app, on the same subscription as your other apps. You've been charged for the rest of the current billing period today.`,
      `Your subscription is now ${money(total)} ${per} for ${o.appsAfter} apps, renewing automatically until you cancel.`,
      "",
      `You asked for Monitoring to start straight away. If you change your mind within 14 days, reply to this email and we'll refund this app's first charge in full.`,
      `Stop monitoring ${name}, or cancel everything, any time in Settings: ${o.site}/dashboard/settings#billing`,
      "",
      `Terms: ${o.site}/terms`,
      `${BUSINESS.tradingName} is a trading name of ${BUSINESS.owner}, ${BUSINESS.address}.`,
    ].join("\n"),
  };
}

/**
 * Stops protecting an app. On a bundle with other apps it comes off the bill
 * straight away, with a credit for unused time. The last app (or an older
 * per-app subscription) stays protected until the end of the paid period.
 */
export async function removeApp(admin: SupabaseClient, userId: string, repo: string, test = false): Promise<"removed" | "ends-later" | "none"> {
  const { data: row } = await admin
    .from("entitlements")
    .select("stripe_subscription_id")
    .eq("user_id", userId)
    .eq("repo", repo)
    .eq("livemode", !test)
    .not("stripe_subscription_id", "is", null)
    .gt("paid_until", new Date().toISOString())
    .limit(1)
    .maybeSingle();
  const subId = row?.stripe_subscription_id as string | undefined;
  if (!subId) return "none";
  const { data: siblings } = await admin.from("entitlements").select("repo").eq("stripe_subscription_id", subId);
  const sub = await stripe(test).subscriptions.retrieve(subId);
  const bundle = asBundle(sub, (siblings ?? []).map((r) => r.repo as string));

  if (bundle && bundle.repos.length > 1) {
    const quantity = extraQuantity(bundle.repos.length - 1);
    if (bundle.extraItem) {
      if (quantity === 0) await stripe(test).subscriptionItems.del(bundle.extraItem.id, { proration_behavior: "create_prorations" });
      else await stripe(test).subscriptionItems.update(bundle.extraItem.id, { quantity, proration_behavior: "create_prorations" });
    }
    await admin.from("entitlements").delete().eq("stripe_subscription_id", subId).eq("repo", repo);
    return "removed";
  }
  await stripe(test).subscriptions.update(subId, { cancel_at_period_end: true });
  return "ends-later";
}
