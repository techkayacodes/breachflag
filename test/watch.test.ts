import { test } from "node:test";
import assert from "node:assert/strict";
import { diffFindings, queueDailyScans } from "../worker/watch";

process.env.STRIPE_SECRET_KEY ??= "sk_test_placeholder"; // billing on unless a test turns it off

test("diff: new, worse and fixed, ignoring no-evidence items", () => {
  const before = [
    { checkId: "DAT-01", title: "Table open", severity: "high" as const },
    { checkId: "CST-03", title: "No max tokens", severity: "low" as const },
    { checkId: "PRV-21", title: "No breach plan", severity: "high" as const, source: "evidence" },
  ];
  const after = [
    { checkId: "CST-03", title: "No max tokens anywhere", severity: "med" as const },
    { checkId: "KEY-01", title: "Key in code", severity: "high" as const },
    { checkId: "PRV-16", title: "No record", severity: "med" as const, source: "evidence" },
  ];
  const d = diffFindings(before, after);
  assert.deepEqual(d.new.map((c) => c.checkId), ["KEY-01"]);
  assert.deepEqual(d.worse.map((c) => c.checkId), ["CST-03"]);
  assert.deepEqual(d.resolved.map((c) => c.checkId), ["DAT-01"]);
});

test("daily watch queues only stale monthly apps", async () => {
  const now = new Date("2026-11-28T09:00:00Z");
  const inserted: unknown[] = [];
  const scans: Record<string, { status: string; created_at: string; installation_id: number }> = {
    "me/old": { status: "done", created_at: "2026-11-27T06:00:00Z", installation_id: 1 },
    "me/fresh": { status: "done", created_at: "2026-11-28T07:00:00Z", installation_id: 1 },
    "me/busy": { status: "running", created_at: "2026-11-26T07:00:00Z", installation_id: 1 },
  };
  const q = (table: string) => {
    const f: Record<string, unknown> = {};
    const chain = {
      select: () => chain,
      eq: (k: string, v: unknown) => ((f[k] = v), chain),
      in: () => chain,
      gt: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () => (table === "scans" ? { data: { id: "s", ...scans[f.target as string] } } : { data: { id: 1, suspended_at: null } }),
      insert: async (row: unknown) => (inserted.push(row), { error: null }),
      then: (r: (v: unknown) => void) => r({ data: Object.keys(scans).map((repo) => ({ user_id: "u", repo })) }),
    };
    return chain;
  };
  const n = await queueDailyScans({ from: q } as never, now);
  assert.equal(n, 1);
  assert.equal((inserted[0] as { target: string; summary: { trigger: string } }).target, "me/old");
  assert.equal((inserted[0] as { summary: { trigger: string } }).summary.trigger, "daily");
});

test("billing off: every scanned repo is watched, once each", async () => {
  const now = new Date("2026-11-28T09:00:00Z");
  const inserted: { target: string }[] = [];
  const q = (table: string) => {
    const chain = {
      select: () => chain,
      eq: () => chain,
      not: () => chain,
      order: () => chain,
      limit: () => chain,
      maybeSingle: async () =>
        table === "scans"
          ? { data: { id: "s", status: "done", created_at: "2026-11-26T06:00:00Z", installation_id: 1 } }
          : { data: { id: 1, suspended_at: null } },
      insert: async (row: { target: string }) => (inserted.push(row), { error: null }),
      then: (r: (v: unknown) => void) =>
        r({ data: [{ user_id: "u", target: "me/a" }, { user_id: "u", target: "me/a" }, { user_id: "u", target: "me/b" }] }),
    };
    return chain;
  };
  process.env.BREACHFLAG_BILLING = "off";
  try {
    assert.equal(await queueDailyScans({ from: q } as never, now), 2);
  } finally {
    delete process.env.BREACHFLAG_BILLING;
  }
  assert.deepEqual(inserted.map((r) => r.target).sort(), ["me/a", "me/b"]);
});
