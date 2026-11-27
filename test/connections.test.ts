import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { checkStripe, checkSupabase, validStripeKey, validSupabaseToken } from "../src/connections";
import { decrypt, encrypt } from "../src/lib/crypto";

test("only read-only key types are accepted", () => {
  assert.ok(validStripeKey("rk_live_" + "a".repeat(24)));
  assert.ok(!validStripeKey("sk_live_" + "a".repeat(24)), "full secret keys refused");
  assert.ok(validSupabaseToken("sbp_fc" + "a".repeat(30)));
  assert.ok(!validSupabaseToken("sbp_" + "a".repeat(40)), "unscoped tokens refused");
});

test("keys are encrypted and decrypted", () => {
  process.env.CONNECTIONS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  const blob = encrypt("rk_live_secret");
  assert.ok(!blob.includes("rk_live_secret"));
  assert.equal(decrypt(blob), "rk_live_secret");
  assert.throws(() => decrypt(blob.replace(/.$/, (c) => (c === "A" ? "B" : "A"))));
});

const fake = (routes: Record<string, unknown>) =>
  (async (url: string, init?: RequestInit) => {
    assert.equal(init?.method, "GET", "connections only ever read");
    const hit = Object.entries(routes).find(([k]) => String(url).includes(k));
    return new Response(JSON.stringify(hit ? hit[1] : {}), { status: hit ? 200 : 404 });
  }) as typeof fetch;

test("Supabase: advisors, auth, network and backups", async () => {
  const r = await checkSupabase("abcdefghijklmnopqrst", "sbp_fc" + "x".repeat(30), fake({
    "/advisors/security": { lints: [{ name: "rls_disabled_in_public", level: "ERROR", detail: "Table public.notes is public — but RLS is off", metadata: { name: "notes" } }] },
    "/config/auth": { mailer_autoconfirm: false, security_captcha_enabled: false, password_min_length: 6, password_hibp_enabled: false, mailer_otp_exp: 3600 },
    "/network-restrictions": { config: { dbAllowedCidrs: ["0.0.0.0/0"] } },
    "/ssl-enforcement": { currentConfig: { database: true } },
    "/database/backups": { pitr_enabled: false, backups: [] },
  }));
  const ids = new Set(r.findings.map((f) => f.checkId));
  for (const id of ["DAT-01", "ABU-01", "AUT-07", "HST-10", "MON-01"]) assert.ok(ids.has(id), id);
  for (const id of ["AUT-06", "AUT-14", "DAT-05"]) assert.ok(r.passed.includes(id), `${id} passed`);
  assert.doesNotMatch(r.findings.map((f) => f.detail).join(" "), /—/);
});

test("Stripe: tax, portal, webhooks and support details", async () => {
  const r = await checkStripe("rk_live_" + "x".repeat(24), fake({
    "/tax/settings": { status: "pending" },
    "/billing_portal/configurations": { data: [{ features: { subscription_cancel: { enabled: false } } }] },
    "/webhook_endpoints": { data: [{ url: "https://a.com/hook", status: "enabled", enabled_events: ["checkout.session.completed"] }] },
    "/account": { business_profile: { support_email: "hi@a.com" } },
  }));
  assert.deepEqual(r.findings.map((f) => f.checkId).sort(), ["PAY-09", "PAY-21", "PMT-09"]);
  assert.ok(r.passed.includes("PAY-30"));
});
