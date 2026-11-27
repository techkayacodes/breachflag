// Regressions found by scanning real repositories and live sites.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { safeFetch } from "../src/lib/url-safety";
import { lookalikeOf } from "../src/lookups/security";
import { scanRepository } from "../src/scanner";

async function repo(files: Record<string, string>) {
  const dir = await mkdtemp(path.join(tmpdir(), "bf-rw-"));
  for (const [p, c] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, p)), { recursive: true });
    await writeFile(path.join(dir, p), c);
  }
  return dir;
}

test("a manual redirect is returned, not followed (http to https check)", async () => {
  const server = createServer((req, res) => {
    if (req.url === "/") res.writeHead(301, { location: "/final" }).end();
    else res.writeHead(200).end("ok");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as { port: number }).port;
  try {
    const manual = await safeFetch(`http://127.0.0.1:${port}/`, { allowPrivate: true, redirect: "manual" });
    assert.equal(manual.status, 301);
    const followed = await safeFetch(`http://127.0.0.1:${port}/`, { allowPrivate: true });
    assert.equal(followed.status, 200);
  } finally {
    server.close();
  }
});

test("official scoped packages aren't lookalikes, real lookalikes still are", () => {
  assert.equal(lookalikeOf("@stripe/stripe-js"), undefined);
  assert.equal(lookalikeOf("@supabase/supabase-js"), undefined);
  assert.ok(lookalikeOf("stripe-js"));
});

test("public read of a product list is fine, public read of personal data isn't", async () => {
  const dir = await repo({
    "package.json": JSON.stringify({ dependencies: { "@supabase/supabase-js": "2.0.0" } }),
    "supabase/migrations/0001.sql": `
create table products (
  -- shown to the customer
  id text primary key, name text, description text
);
alter table products enable row level security;
create policy "public read" on products for select using (true);
create table profiles (id uuid primary key, email text);
alter table profiles enable row level security;
create policy "public read" on profiles for select using (true);`,
    "schema.sql": `create policy "public read" on profiles for select using (true);`,
  });
  const r = await scanRepository(dir);
  const open = r.findings.filter((f) => f.title === "Database policy lets everyone through");
  assert.equal(open.length, 1, "only profiles, reported once");
  assert.match(open[0].evidence ?? "", /profiles/);
});

test("an error message mentioning insert isn't user content, and test folders are skipped", async () => {
  const dir = await repo({
    "package.json": JSON.stringify({ dependencies: { next: "16.0.0" } }),
    "src/lib/db.ts": "throw new Error(`Subscription insert/update failed: ${e.message}`);",
    "test/fixtures/.env": "STRIPE_SECRET_KEY=sk_live_abcdefghijklmnopqrstuvwxyz0123456789",
    "src/app/page.test.tsx": "const k = 'sk_live_abcdefghijklmnopqrstuvwxyz0123456789';",
  });
  const r = await scanRepository(dir);
  assert.equal(r.profile.ugc, false);
  assert.ok(!r.findings.some((f) => /^(KEY|SEC)-0[17]$/.test(f.checkId) || f.checkId === "SEC-02"), JSON.stringify(r.findings.map((f) => f.checkId)));
});
