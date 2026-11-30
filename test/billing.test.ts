import assert from "node:assert/strict";
import { test } from "node:test";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import Stripe from "stripe";

process.env.FREE_GITHUB_LOGINS = "ThomasLRW, someone";
process.env.STRIPE_SECRET_KEY ??= "sk_test_placeholder"; // billing on for these tests
const user = (login: string) =>
  ({ id: "u1", identities: [{ provider: "github", identity_data: { user_name: login } }] }) as unknown as User;

/** Minimal fake of the Supabase query builder, recording writes. */
function fakeDb(tables: Record<string, Record<string, unknown>[]>) {
  const writes: { table: string; op: string; row: unknown; opts?: unknown }[] = [];
  const from = (table: string) => {
    let rows = [...(tables[table] ?? [])];
    const b: Record<string, unknown> = {};
    const chain = () => b;
    Object.assign(b, {
      select: chain,
      order: chain,
      limit: chain,
      eq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] === v)), b),
      neq: (c: string, v: unknown) => ((rows = rows.filter((r) => r[c] !== v)), b),
      gt: (c: string, v: string) => ((rows = rows.filter((r) => String(r[c]) > v)), b),
      maybeSingle: () => Promise.resolve({ data: rows[0] ?? null }),
      upsert: (row: unknown, opts?: unknown) => (writes.push({ table, op: "upsert", row, opts }), Promise.resolve({ error: null })),
      then: (res: (v: unknown) => unknown) => res({ data: rows, count: rows.length }),
    });
    return b;
  };
  return { db: { from } as unknown as SupabaseClient, writes };
}

test("free accounts skip payment, case-insensitively", async () => {
  const { isFreeAccount } = await import("../src/lib/billing");
  assert.ok(isFreeAccount(user("thomaslrw")));
  assert.ok(!isFreeAccount(user("stranger")));
});

test("monthly plan is preferred, expired and cancelled plans don't count", async () => {
  const { activeEntitlement } = await import("../src/lib/billing");
  const future = new Date(Date.now() + 86400e3).toISOString();
  const past = new Date(Date.now() - 86400e3).toISOString();
  const { db } = fakeDb({
    entitlements: [
      { user_id: "u1", repo: "o/a", plan: "pass", status: "active", paid_until: future },
      { user_id: "u1", repo: "o/a", plan: "monthly", status: "active", paid_until: future },
      { user_id: "u1", repo: "o/b", plan: "pass", status: "active", paid_until: past },
      { user_id: "u1", repo: "o/c", plan: "monthly", status: "canceled", paid_until: future },
    ],
  });
  assert.equal((await activeEntitlement(db, "u1", "o/a"))?.plan, "monthly");
  assert.equal(await activeEntitlement(db, "u1", "o/b"), null);
  assert.equal(await activeEntitlement(db, "u1", "o/c"), null);
});

test("first full scan is free, then a plan is needed; failed scans don't count", async () => {
  const { canScan, firstScanFree } = await import("../src/lib/billing");
  const none = fakeDb({ scans: [], entitlements: [] }).db;
  assert.ok(await firstScanFree(none, "u1"));
  assert.ok(await canScan(none, user("stranger"), "o/a"));
  const failedOnly = fakeDb({ scans: [{ user_id: "u1", status: "failed" }], entitlements: [] }).db;
  assert.ok(await canScan(failedOnly, user("stranger"), "o/a"));
  const scanned = fakeDb({ scans: [{ user_id: "u1", status: "done" }], entitlements: [] }).db;
  assert.ok(!(await firstScanFree(scanned, "u1")));
  assert.ok(!(await canScan(scanned, user("stranger"), "o/a")));
});

test("checkout prices: £4.99 a month or £49 a year, inline unless a price ID is set", async () => {
  const { lineItem, PLANS } = await import("../src/lib/billing");
  assert.deepEqual(Object.keys(PLANS), ["monthly", "yearly"]);
  const m = lineItem("monthly");
  assert.equal(m.price_data?.unit_amount, 499);
  assert.equal(m.price_data?.recurring?.interval, "month");
  assert.equal(lineItem("yearly").price_data?.unit_amount, 4900);
  assert.equal(lineItem("yearly").price_data?.recurring?.interval, "year");
  process.env.STRIPE_PRICE_YEARLY = "price_123";
  try {
    assert.deepEqual(lineItem("yearly"), { price: "price_123", quantity: 1 });
  } finally {
    delete process.env.STRIPE_PRICE_YEARLY;
  }
});

test("billing off: every app can scan and counts as monthly", async () => {
  const { activeEntitlement, canScan } = await import("../src/lib/billing");
  const { db } = fakeDb({ entitlements: [] });
  process.env.BREACHFLAG_BILLING = "off";
  try {
    assert.equal((await activeEntitlement(db, "u1", "o/none"))?.plan, "monthly");
    assert.ok(await canScan(db, user("stranger"), "o/none"));
  } finally {
    delete process.env.BREACHFLAG_BILLING;
  }
  assert.equal(await activeEntitlement(db, "u1", "o/none"), null);
});

test("a paid one-off checkout grants a 7-day pass, once", async () => {
  const { grantFromSession } = await import("../src/lib/billing");
  const { db, writes } = fakeDb({});
  const session = {
    id: "cs_1",
    mode: "payment",
    status: "complete",
    payment_status: "paid",
    metadata: { user_id: "u1", repo: "o/a", plan: "pass" },
  } as unknown as Stripe.Checkout.Session;
  await grantFromSession(db, session);
  assert.equal(writes.length, 1);
  const row = writes[0].row as { plan: string; paid_until: string; stripe_session_id: string };
  assert.equal(row.plan, "pass");
  assert.equal(row.stripe_session_id, "cs_1");
  const days = (new Date(row.paid_until).getTime() - Date.now()) / 86400e3;
  assert.ok(days > 6.9 && days < 7.1);
  assert.deepEqual(writes[0].opts, { onConflict: "stripe_session_id", ignoreDuplicates: true });

  await grantFromSession(db, { ...session, payment_status: "unpaid" } as Stripe.Checkout.Session);
  await grantFromSession(db, { ...session, metadata: {} } as Stripe.Checkout.Session);
  assert.equal(writes.length, 1, "unpaid or unlabelled sessions grant nothing");
});

test("Stripe webhook signatures are verified", () => {
  const s = new Stripe("sk_test_dummy");
  const payload = JSON.stringify({ id: "evt_1", object: "event", type: "ping", data: { object: {} } });
  const header = s.webhooks.generateTestHeaderString({ payload, secret: "whsec_test" });
  assert.equal(s.webhooks.constructEvent(payload, header, "whsec_test").id, "evt_1");
  assert.throws(() => s.webhooks.constructEvent(payload, header, "whsec_wrong"));
  assert.throws(() => s.webhooks.constructEvent(payload.replace("ping", "pong"), header, "whsec_test"));
});

test("new issues are those not in the previous scan", async () => {
  const { newIssuesSince } = await import("../worker/alerts");
  const { db } = fakeDb({
    scans: [{ id: "old", user_id: "u1", target: "o/a", status: "done" }],
    findings: [{ scan_id: "old", check_id: "SEC-02", title: "Key in the code" }],
  });
  const r = await newIssuesSince(db, { id: "new", user_id: "u1", target: "o/a" }, [
    { checkId: "SEC-02", title: "Key in the code" },
    { checkId: "CKS-01", title: "Trackers load before visitors consent" },
  ]);
  assert.equal(r.count, 1);
  assert.deepEqual(r.titles, ["Trackers load before visitors consent"]);
  assert.equal(r.previousScanId, "old");
});

test("billing: rounded prices per currency", async () => {
  const { currencyForCountry, priceLabel, lineItem } = await import("../src/lib/billing");
  assert.equal(currencyForCountry("GB"), "gbp");
  assert.equal(currencyForCountry(null), "gbp", "unknown country pays in pounds");
  assert.equal(currencyForCountry("de"), "eur");
  assert.equal(currencyForCountry("IE"), "eur");
  assert.equal(currencyForCountry("US"), "usd");
  assert.equal(currencyForCountry("CA"), "usd");
  assert.equal(priceLabel("monthly", "gbp"), "£4.99");
  assert.equal(priceLabel("yearly", "gbp"), "£49");
  assert.equal(priceLabel("monthly", "usd"), "$5.99");
  assert.equal(priceLabel("yearly", "eur"), "€59");
  const item = lineItem("monthly", "usd");
  assert.equal(item.price_data?.currency, "usd");
  assert.equal(item.price_data?.unit_amount, 599);
  assert.equal(lineItem("yearly").price_data?.unit_amount, 4900, "pounds by default");
});
