import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { planFixes } from "../src/fixer";
import { loadRepository } from "../src/scanner/files";

const fixture = (name: string) => path.join(import.meta.dirname, "fixtures", name);
const NOW = new Date("2026-11-27T12:00:00Z");

test("fixes what is safe to fix, and only that", async () => {
  const ctx = await loadRepository(fixture("fixable-app"));
  ctx.files.push({ path: ".env.production", content: "STRIPE_SECRET_KEY=sk_test_x\n" });
  const { fixes, changes } = planFixes(ctx, { contactEmail: "me@example.com", verifyToken: "bf-token", now: NOW });
  const ids = new Set(fixes.flatMap((f) => f.ids));
  for (const id of ["SEC-02", "SEC-01", "MKT-03", "SEC-10", "SEC-15", "SEC-28", "CKS-20", "ACC-10", "ACC-11"]) assert.ok(ids.has(id), id);
  const byPath = new Map(changes.map((c) => [c.path, c.content]));

  assert.equal(byPath.get(".env.production"), null, ".env file is deleted");
  assert.match(byPath.get(".gitignore")!, /^\.env\*\.local$/m);
  assert.match(byPath.get(".gitignore")!, /^!\.env\.example$/m);

  const page = byPath.get("src/app/page.tsx")!;
  assert.match(page, /name="newsletter" \/>/, "marketing box un-ticked");
  assert.match(page, /checked=\{agreed\}/, "controlled checkbox left alone");
  assert.match(page, /name="remember" defaultChecked/, "unrelated checkbox left alone");
  assert.match(page, /youtube-nocookie\.com\/embed\/abc123/);

  const layout = byPath.get("src/app/layout.tsx")!;
  assert.match(layout, /<html lang="en" className="dark">/);
  assert.match(layout, /content="width=device-width, initial-scale=1"/);

  const vercel = JSON.parse(byPath.get("vercel.json")!);
  assert.equal(vercel.framework, "nextjs", "existing settings kept");
  assert.ok(vercel.headers[0].headers.some((h: { key: string }) => h.key === "X-Frame-Options"));
  assert.match(byPath.get("next.config.ts")!, /productionBrowserSourceMaps: false/);
  assert.match(byPath.get("public/.well-known/security.txt")!, /Contact: mailto:me@example\.com/);
  assert.equal(byPath.get("public/breachflag-verify.txt"), "bf-token\n");

  const migration = [...byPath.entries()].find(([p]) => p.includes("breachflag_row_level_security"))!;
  assert.ok(migration[0].startsWith("supabase/migrations/20261127120000_"));
  assert.match(migration[1]!, /enable row level security;[\s\S]*notes[\s\S]*user_id/);
  assert.match(migration[1]!, /public\.profiles[\s\S]*= id\)/, "profiles keyed by id");
  assert.doesNotMatch(migration[1]!, /public\.products/, "no owner column: left for a human");
  assert.doesNotMatch(migration[1]!, /public\.posts/, "already protected");
});

test("a clean app gets no changes", async () => {
  const ctx = await loadRepository(fixture("clean-app"));
  const { changes } = planFixes(ctx, {});
  assert.deepEqual(changes, []);
});

test("pull request is built with one commit on a new branch", async () => {
  const { openPullRequest } = await import("../src/lib/github/app");
  const real = globalThis.fetch;
  const calls: { method: string; path: string; body: Record<string, unknown> | null }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method: init?.method ?? "GET", path: url.pathname, body });
    const reply = (o: object) => new Response(JSON.stringify(o), { status: 201 });
    if (url.pathname.endsWith("/git/commits/base123")) return reply({ tree: { sha: "tree0" } });
    if (url.pathname.endsWith("/git/trees")) return reply({ sha: "tree1" });
    if (url.pathname.endsWith("/git/commits")) return reply({ sha: "commit1" });
    if (url.pathname.endsWith("/git/refs")) return reply({});
    if (url.pathname.endsWith("/pulls")) return reply({ html_url: "https://github.com/o/r/pull/1" });
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  try {
    const url = await openPullRequest("tok", "o/r", {
      baseSha: "base123",
      baseBranch: "main",
      branch: "breachflag/fixes-abc",
      title: "t",
      body: "b",
      message: "m",
      changes: [
        { path: "a.txt", content: "hi\n" },
        { path: ".env", content: null },
      ],
    });
    assert.equal(url, "https://github.com/o/r/pull/1");
    const tree = calls.find((c) => c.path.endsWith("/git/trees"))!.body as { base_tree: string; tree: { path: string; sha?: null; content?: string }[] };
    assert.equal(tree.base_tree, "tree0");
    assert.deepEqual(tree.tree.find((t) => t.path === ".env"), { path: ".env", mode: "100644", type: "blob", sha: null });
    assert.deepEqual(calls.find((c) => c.path.endsWith("/git/commits"))!.body, { message: "m", tree: "tree1", parents: ["base123"] });
    assert.deepEqual(calls.find((c) => c.path.endsWith("/git/refs"))!.body, { ref: "refs/heads/breachflag/fixes-abc", sha: "commit1" });
    assert.deepEqual(calls.find((c) => c.path.endsWith("/pulls"))!.body, { title: "t", head: "breachflag/fixes-abc", base: "main", body: "b" });
    assert.ok(!calls.some((c) => c.method === "PATCH" || c.method === "PUT" || c.method === "DELETE"), "never touches existing branches");
  } finally {
    globalThis.fetch = real;
  }
});
