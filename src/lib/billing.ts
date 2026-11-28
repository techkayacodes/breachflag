import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import Stripe from "stripe";
import { githubLogin } from "./github/identity";
import { billingOn } from "./billing-mode";

export { billingOn };

// Plans: a one-off 7-day pass for one app, or a monthly subscription per app.

export const PASS_DAYS = 7;
const GRACE_MS = 24 * 3600 * 1000;

export const PLANS = {
  pass: { name: "One-off scan", price: "£4.99", envPrice: "STRIPE_PRICE_ONE_OFF", mode: "payment" as const },
  monthly: { name: "Monthly", price: "£9.99 a month", envPrice: "STRIPE_PRICE_MONTHLY", mode: "subscription" as const },
};
export type PlanId = keyof typeof PLANS;

let client: Stripe | undefined;
export function stripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  client ??= new Stripe(key);
  return client;
}

export function priceId(plan: PlanId): string {
  const id = process.env[PLANS[plan].envPrice];
  if (!id) throw new Error(`${PLANS[plan].envPrice} is not set`);
  return id;
}

/** GitHub usernames that never pay (the owner's own testing). */
export function isFreeAccount(user: User): boolean {
  const login = githubLogin(user)?.toLowerCase();
  const list = (process.env.FREE_GITHUB_LOGINS ?? "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return Boolean(login && list.includes(login));
}

export type Entitlement = { plan: PlanId; paid_until: string; status: string };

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
  return !billingOn() || isFreeAccount(user) || (await activeEntitlement(db, user.id, repo)) !== null;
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
  const plan = session.metadata?.plan as PlanId | undefined;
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
