// Adding and removing apps on one Monitoring subscription, against a
// stand-in Stripe and database.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { addAppToBundle, addedAppEmail, protectionBundle, removeApp, setStripeClient } from "../src/lib/billing";

type Row = Record<string, unknown>;

function fakeDb(entitlements: Row[]) {
  const query = (table: Row[], filters: ((r: Row) => boolean)[] = []) => {
    const rows = () => table.filter((r) => filters.every((f) => f(r)));
    const api = {
      select: () => api,
      eq: (k: string, v: unknown) => query(table, [...filters, (r) => r[k] === v]),
      not: (k: string) => query(table, [...filters, (r) => r[k] != null]),
      gt: (k: string, v: string) => query(table, [...filters, (r) => String(r[k]) > v]),
      limit: () => api,
      maybeSingle: () => Promise.resolve({ data: rows()[0] ?? null }),
      then: (resolve: (x: unknown) => void) => resolve({ data: rows() }),
    };
    return api;
  };
  return {
    entitlements,
    from: () => ({
      select: () => query(entitlements),
      upsert: (row: Row) => {
        const i = entitlements.findIndex((r) => r.stripe_subscription_id === row.stripe_subscription_id && r.repo === row.repo);
        if (i >= 0) entitlements[i] = { ...entitlements[i], ...row };
        else entitlements.push(row);
        return Promise.resolve({ error: null });
      },
      delete: () => ({
        eq: (k1: string, v1: unknown) => ({
          eq: (k2: string, v2: unknown) => {
            for (let i = entitlements.length - 1; i >= 0; i--) if (entitlements[i][k1] === v1 && entitlements[i][k2] === v2) entitlements.splice(i, 1);
            return Promise.resolve({ error: null });
          },
        }),
      }),
    }),
  } as unknown as SupabaseClient & { entitlements: Row[] };
}

function fakeStripe() {
  const price = (seat: string) => ({ id: `price_${seat}`, lookup_key: `breachflag_protection_${seat}_monthly_gbp`, recurring: { interval: "month" } });
  const sub = {
    id: "sub_1",
    status: "active",
    currency: "gbp",
    cancel_at_period_end: false,
    metadata: { kind: "bundle" },
    items: { data: [{ id: "si_first", quantity: 1, price: price("first"), current_period_end: 2_000_000_000 }] as Row[] },
  };
  const calls: string[] = [];
  const charges: string[] = [];
  const s = {
    sub,
    calls,
    charges,
    subscriptions: {
      retrieve: async () => sub,
      update: async (_id: string, p: Row) => {
        calls.push(`sub.update ${JSON.stringify(p)}`);
        Object.assign(sub, { cancel_at_period_end: p.cancel_at_period_end });
        return sub;
      },
    },
    subscriptionItems: {
      create: async (p: Row) => {
        calls.push(`item.create qty=${p.quantity}`);
        charges.push(`${p.proration_behavior}/${p.payment_behavior}`);
        sub.items.data.push({ id: "si_extra", quantity: p.quantity, price: price("extra"), current_period_end: 2_000_000_000 });
      },
      update: async (id: string, p: Row) => {
        calls.push(`item.update qty=${p.quantity}`);
        if (p.payment_behavior) charges.push(`${p.proration_behavior}/${p.payment_behavior}`);
        sub.items.data.find((i) => i.id === id)!.quantity = p.quantity;
      },
      del: async (id: string) => {
        calls.push("item.del");
        sub.items.data = sub.items.data.filter((i) => i.id !== id);
      },
    },
    prices: { list: async () => ({ data: [price("extra")] }) },
  };
  return s;
}

// livemode defaults to true in the database.
const paid = (repo: string, livemode = true) => ({ user_id: "u1", repo, plan: "monthly", status: "active", paid_until: "2033-01-01T00:00:00.000Z", stripe_subscription_id: "sub_1", livemode });

test("bundle: adding apps grows the extra quantity, removing shrinks it, the last one ends at period end", async () => {
  const s = fakeStripe();
  setStripeClient(s as unknown as Stripe);
  try {
    const db = fakeDb([paid("o/a")]);
    let bundle = await protectionBundle(db, "u1");
    assert.deepEqual(bundle?.repos, ["o/a"]);

    const consent = new Date("2026-12-01T10:00:00Z");
    await addAppToBundle(db, "u1", bundle!, "o/b", consent);
    assert.deepEqual(s.calls, ["item.create qty=1"], "second app adds one extra");
    bundle = await protectionBundle(db, "u1");
    await addAppToBundle(db, "u1", bundle!, "o/c", consent);
    assert.equal(s.calls.at(-1), "item.update qty=2");
    await addAppToBundle(db, "u1", (await protectionBundle(db, "u1"))!, "o/c", consent);
    assert.equal(s.calls.length, 2, "adding the same app twice does nothing");
    assert.deepEqual(db.entitlements.map((r) => r.repo).sort(), ["o/a", "o/b", "o/c"]);
    assert.deepEqual(s.charges, ["always_invoice/error_if_incomplete", "always_invoice/error_if_incomplete"], "charged now, or not at all");
    const added = db.entitlements.find((r) => r.repo === "o/b");
    assert.equal(added?.consent_at, consent.toISOString(), "consent is recorded");
    assert.equal(added?.terms_version, (await import("../src/lib/business")).BUSINESS.termsVersion);

    assert.equal(await removeApp(db, "u1", "o/c"), "removed");
    assert.equal(s.calls.at(-1), "item.update qty=1");
    assert.equal(await removeApp(db, "u1", "o/b"), "removed");
    assert.equal(s.calls.at(-1), "item.del", "back to one app: no extras");
    assert.equal(await removeApp(db, "u1", "o/a"), "ends-later");
    assert.match(s.calls.at(-1)!, /cancel_at_period_end":true/);
    assert.deepEqual(db.entitlements.map((r) => r.repo), ["o/a"], "the last app stays protected until the period ends");
    assert.equal(await protectionBundle(db, "u1"), null, "an ending subscription can't take new apps");
    assert.equal(await removeApp(db, "u1", "o/zzz"), "none");
  } finally {
    setStripeClient(undefined);
  }
});

test("bundle: the confirmation email covers what, price, renewal, refund and cancelling", async () => {
  const s = fakeStripe();
  setStripeClient(s as unknown as Stripe);
  try {
    const bundle = (await protectionBundle(fakeDb([paid("o/a")]), "u1"))!;
    const mail = addedAppEmail({ repo: "o/b", bundle, appsAfter: 2, site: "https://breachflag.com" });
    assert.match(mail.subject, /b is now monitored/);
    assert.match(mail.text, /£3\.99 a month for this app/);
    assert.match(mail.text, /now £8\.98 a month for 2 apps/);
    assert.match(mail.text, /within 14 days/);
    assert.match(mail.text, /dashboard\/settings#billing/);
    assert.match(mail.text, /breachflag\.com\/terms/);
  } finally {
    setStripeClient(undefined);
  }
});

test("customer view: test-mode purchases only count in test mode, and new rows record the mode", async () => {
  const s = fakeStripe();
  setStripeClient(s as unknown as Stripe);
  try {
    const live = fakeDb([paid("o/a", false)]);
    assert.equal(await protectionBundle(live, "u1"), null, "a test purchase never counts as a live one");
    const bundle = await protectionBundle(live, "u1", true);
    assert.deepEqual(bundle?.repos, ["o/a"]);
    assert.equal(bundle?.test, true);
    await addAppToBundle(live, "u1", bundle!, "o/b", new Date());
    assert.equal(live.entitlements.find((r) => r.repo === "o/b")?.livemode, false);
    const liveDb = fakeDb([paid("o/a")]);
    const liveBundle = await protectionBundle(liveDb, "u1");
    await addAppToBundle(liveDb, "u1", liveBundle!, "o/b", new Date());
    assert.equal(liveDb.entitlements.find((r) => r.repo === "o/b")?.livemode, true);
  } finally {
    setStripeClient(undefined);
  }
});
