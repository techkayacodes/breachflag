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

test("a full scan needs Monitoring, even the first one", async () => {
  const { canScan } = await import("../src/lib/billing");
  const none = fakeDb({ scans: [], entitlements: [] }).db;
  assert.ok(!(await canScan(none, user("stranger"), "o/a")), "no free first scan");
  const paid = fakeDb({
    scans: [],
    entitlements: [{ user_id: "u1", repo: "o/a", plan: "monthly", status: "active", paid_until: "2999-01-01T00:00:00.000Z" }],
  }).db;
  assert.ok(await canScan(paid, user("stranger"), "o/a"));
});

test("prices: first app and extra apps, in pounds, euros and dollars", async () => {
  const { currencyForCountry, priceLabel, lookupKey, PRICES, PLANS } = await import("../src/lib/billing");
  assert.deepEqual(Object.keys(PLANS), ["monthly", "yearly"]);
  assert.equal(currencyForCountry("GB"), "gbp");
  assert.equal(currencyForCountry(null), "gbp", "unknown country pays in pounds");
  assert.equal(currencyForCountry("de"), "eur");
  assert.equal(currencyForCountry("US"), "usd");
  assert.equal(currencyForCountry("CA"), "cad");
  assert.equal(currencyForCountry("AU"), "aud");
  assert.equal(currencyForCountry("NZ"), "usd");
  assert.equal(priceLabel("monthly", "gbp"), "£4.99");
  assert.equal(priceLabel("yearly", "gbp"), "£49");
  assert.equal(priceLabel("monthly", "gbp", "extra"), "£3.99");
  assert.equal(priceLabel("yearly", "gbp", "extra"), "£39");
  assert.equal(priceLabel("monthly", "usd"), "$5.99");
  assert.equal(priceLabel("monthly", "eur", "extra"), "€4.99");
  assert.equal(PRICES.usd.extra.yearly, 4900);
  assert.equal(priceLabel("monthly", "aud"), "A$8.99");
  assert.equal(priceLabel("yearly", "aud", "extra"), "A$69");
  assert.equal(priceLabel("monthly", "cad"), "C$7.99");
  assert.equal(priceLabel("yearly", "cad", "extra"), "C$59");
  assert.equal(lookupKey("extra", "monthly", "gbp"), "breachflag_protection_extra_monthly_gbp");
});

test("currency: a visitor's choice wins over their country", async () => {
  const { visitorCurrency } = await import("../src/lib/billing");
  assert.equal(visitorCurrency("GB", "aud"), "aud");
  assert.equal(visitorCurrency("CA", null), "cad");
  assert.equal(visitorCurrency("US", "nonsense"), "usd", "an unknown choice is ignored");
});

test("bundle: one subscription, first app plus extras", async () => {
  const { asBundle, extraQuantity, seatOf } = await import("../src/lib/billing");
  assert.equal(extraQuantity(1), 0);
  assert.equal(extraQuantity(3), 2);
  assert.equal(extraQuantity(0), 0);
  const price = (seat: string, interval = "month") =>
    ({ id: `p_${seat}`, lookup_key: `breachflag_protection_${seat}_monthly_gbp`, recurring: { interval } }) as unknown as Stripe.Price;
  assert.equal(seatOf(price("extra")), "extra");
  assert.equal(seatOf({ lookup_key: null } as unknown as Stripe.Price), null);
  const sub = (o: Partial<{ kind: string; status: string; cancel: boolean; extra: boolean; interval: string }> = {}) =>
    ({
      id: "sub_1",
      status: o.status ?? "active",
      currency: "gbp",
      cancel_at_period_end: o.cancel ?? false,
      metadata: o.kind === undefined ? { kind: "bundle" } : o.kind ? { kind: o.kind } : {},
      items: { data: [{ id: "si_first", price: price("first", o.interval) }, ...(o.extra ? [{ id: "si_extra", price: price("extra") }] : [])] },
    }) as unknown as Stripe.Subscription;
  const b = asBundle(sub({ extra: true }), ["o/a", "o/b"]);
  assert.equal(b?.plan, "monthly");
  assert.equal(b?.currency, "gbp");
  assert.equal(b?.extraItem?.id, "si_extra");
  assert.equal(asBundle(sub({ interval: "year" }), ["o/a"])?.plan, "yearly");
  assert.equal(asBundle(sub({ kind: "" }), ["o/a"]), null, "older per-app subscriptions aren't bundles");
  assert.equal(asBundle(sub({ status: "canceled" }), ["o/a"]), null);
  assert.equal(asBundle(sub({ cancel: true }), ["o/a"]), null, "a subscription that's ending can't take new apps");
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

