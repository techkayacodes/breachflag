import { test } from "node:test";
import assert from "node:assert/strict";
import { handle } from "../src/lib/mcp/rpc";
import { hashToken, newToken } from "../src/lib/mcp/tokens";

// A tiny stand-in for the database: returns rows per table, ignoring filters.
function fakeDb(tables: Record<string, unknown[]>) {
  return {
    from(table: string) {
      const rows = tables[table] ?? [];
      const chain: Record<string, unknown> = {};
      for (const k of ["select", "eq", "in", "gt", "order", "limit", "neq"]) chain[k] = () => chain;
      chain.maybeSingle = async () => ({ data: rows[0] ?? null });
      chain.then = (r: (v: unknown) => void) => r({ data: rows });
      return chain;
    },
  };
}

const scan = { id: "s1", target: "me/my-app", status: "done", created_at: "2026-11-27", finished_at: "2026-11-27T10:00:00Z", installation_id: 1, summary: { counts: { high: 1, med: 0, low: 0 }, changes: { new: [{ title: "Key in the code" }], worse: [], resolved: [] } } };
const findings = [
  { check_id: "SEC-02", severity: "high", title: "Stripe key in the code", detail: "d", fix: "Revoke it.", evidence: { file: "src/stripe.ts", line: 3, excerpt: "sk_live_…" }, source: "code", resolved_at: null },
  { check_id: "PRV-21", severity: "high", title: "No breach plan", detail: "d", fix: "Write one.", evidence: null, source: "evidence", resolved_at: null },
];

test("keys are random and only hashes are compared", () => {
  const a = newToken();
  assert.match(a.token, /^bf_[A-Za-z0-9_-]{32}$/);
  assert.equal(a.hash, hashToken(a.token));
  assert.notEqual(a.token, newToken().token);
});

test("MCP: initialize, list tools, read issues and fix prompt", async () => {
  const db = () => fakeDb({ scans: [scan], findings, entitlements: [] }) as never;
  const init = (await handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, "u", db)) as { result: { instructions: string; serverInfo: { name: string } } };
  assert.equal(init.result.serverInfo.name, "breachflag");
  assert.match(init.result.instructions, /only reads/);
  assert.equal(await handle({ jsonrpc: "2.0", method: "notifications/initialized" }, "u", db), null);
  const list = (await handle({ jsonrpc: "2.0", id: 2, method: "tools/list" }, "u", db)) as { result: { tools: { name: string }[] } };
  assert.deepEqual(list.result.tools.map((t) => t.name), ["list_apps", "get_issues", "get_fix_prompt", "what_changed", "rescan", "check_before_merge", "quick_check"]);
  const text = async (name: string, args: Record<string, unknown> = {}) =>
    ((await handle({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: args } }, "u", db)) as { result: { content: { text: string }[] } }).result.content[0].text;
  assert.match(await text("list_apps"), /me\/my-app: 1 high, 0 medium, 0 low open, 1 new/);
  const issues = await text("get_issues", { app: "my-app" });
  assert.match(issues, /\[KEY-01\] High: Stripe key in the code\. Where: src\/stripe\.ts:3/);
  assert.doesNotMatch(issues, /breach plan/, "no-evidence items left out by default");
  assert.match(await text("get_issues", { app: "my-app", area: "compliance", include_no_evidence: true }), /PRV-21/);
  assert.match(await text("get_fix_prompt", { app: "me/my-app" }), /Issues to fix/);
  assert.match(await text("what_changed", { app: "my-app" }), /New \(1\):\n- Key in the code/);
  assert.match(await text("get_issues", { app: "nope" }), /Your apps: me\/my-app/);
  const bad = (await handle({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "delete_everything" } }, "u", db)) as { error: { code: number } };
  assert.equal(bad.error.code, -32602);
});

test("MCP: no key leads with Monitoring, then hands over the free quick check", async () => {
  const db = () => fakeDb({ scans: [scan], findings }) as never;
  const init = (await handle({ jsonrpc: "2.0", id: 1, method: "initialize" }, null, db)) as { result: { instructions: string } };
  assert.match(init.result.instructions, /isn't on BreachFlag Monitoring/);
  const list = (await handle({ jsonrpc: "2.0", id: 2, method: "tools/list" }, null, db)) as { result: { tools: { name: string }[] } };
  assert.ok(list.result.tools.some((t) => t.name === "quick_check"));
  for (const name of ["get_issues", "quick_check", "list_apps"]) {
    const r = (await handle({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: { app: "my-app" } } }, null, db)) as { result: { content: { text: string }[]; isError: boolean } };
    const text = r.result.content[0].text;
    assert.equal(r.result.isError, false);
    assert.match(text.split("\n")[0], /^BreachFlag Monitoring is needed/, "upgrade comes first");
    assert.match(text, /npx breachflag --agent/);
    assert.match(text, /not a full check/);
    assert.doesNotMatch(text, /Stripe key in the code/, "no scan results leak to guests");
  }
});

test("MCP: a key without Monitoring gets the same upgrade-first reply", async () => {
  const before = { billing: process.env.BREACHFLAG_BILLING, stripe: process.env.STRIPE_SECRET_KEY };
  process.env.BREACHFLAG_BILLING = "";
  process.env.STRIPE_SECRET_KEY = "sk_test_x";
  try {
    const db = () => fakeDb({ scans: [scan], findings, entitlements: [] }) as never;
    const r = (await handle({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_issues", arguments: { app: "my-app" } } }, "u", db)) as { result: { content: { text: string }[] } };
    assert.match(r.result.content[0].text, /^BreachFlag Monitoring is needed/);
    assert.match(r.result.content[0].text, /dashboard\/buy/);
    const paid = () => fakeDb({ scans: [scan], findings, entitlements: [{ status: "active" }] }) as never;
    const ok = (await handle({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "get_issues", arguments: { app: "my-app" } } }, "u", paid)) as { result: { content: { text: string }[] } };
    assert.match(ok.result.content[0].text, /Stripe key in the code/);
  } finally {
    process.env.BREACHFLAG_BILLING = before.billing;
    if (before.stripe === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = before.stripe;
  }
});

test("MCP: pre-merge check runs locally and compares with known issues", async () => {
  const db = () => fakeDb({ scans: [scan], findings, entitlements: [] }) as never;
  const r = (await handle({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "check_before_merge", arguments: {} } }, "u", db)) as { result: { content: { text: string }[] } };
  const text = r.result.content[0].text;
  assert.match(text, /Pre-merge check for me\/my-app/);
  assert.match(text, /npx breachflag --agent/);
  assert.match(text, /\[KEY-01\] Stripe key in the code/);
  assert.doesNotMatch(text, /breach plan/);
  assert.match(text, /including the AI review, automatically/);
});
