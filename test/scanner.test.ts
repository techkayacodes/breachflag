import { catalogItem, toCatalogIds } from "../src/lib/catalog";
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { CHECK_IDS, scanRepository } from "../src/scanner";

const fixture = (name: string) => path.join(import.meta.dirname, "fixtures", name);
const ids = (r: Awaited<ReturnType<typeof scanRepository>>) => new Set(r.findings.map((f) => f.checkId));

test("leaky app: finds the planted issues", async () => {
  const r = await scanRepository(fixture("leaky-app"));
  const found = ids(r);
  for (const id of ["KEY-01", "DAT-01", "PMT-01", "HST-04", "CKS-02", "CKS-15", "CKS-14", "PRV-01", "LGL-06", "PRV-11", "MKT-03", "ACC-01", "ACC-10", "AIX-01"]) {
    assert.ok(found.has(id), `expected ${id}, got ${[...found].join(", ")}`);
  }
  const titles = r.findings.map((f) => f.title);
  assert.ok(titles.some((t) => t.includes("Stripe live secret key")));
  assert.ok(titles.some((t) => t.includes("public variable")));
  assert.ok(titles.some((t) => t.includes("Environment file")));
  assert.ok(titles.some((t) => t.includes('"profiles"')));
  assert.ok(!titles.some((t) => t.includes('"notes" has no')), "notes has RLS enabled");
  assert.ok(titles.some((t) => t.includes("lets everyone through")));
  assert.equal(r.findings[0].severity, "high", "sorted with high first");
});

test("leaky app: never prints a full secret", async () => {
  const r = await scanRepository(fixture("leaky-app"));
  for (const f of r.findings) {
    if (f.evidence) assert.ok(!/sk_live_\w{16,}/.test(f.evidence), f.evidence);
  }
});

test("clean app: no issues", async () => {
  const r = await scanRepository(fixture("clean-app"));
  assert.deepEqual(r.findings.map((f) => `${f.checkId} ${f.title}`), []);
});

test("finds legal pages linked the way AI builders do it", async () => {
  for (const name of ["router-app", "external-legal-app"]) {
    const found = ids(await scanRepository(fixture(name)));
    assert.ok(!found.has("PRV-01"), `${name}: privacy policy should be found`);
    assert.ok(!found.has("LGL-06"), `${name}: terms should be found`);
  }
});

test("every finding uses an ID its check declares", async () => {
  const r = await scanRepository(fixture("leaky-app"));
  const declared = new Set(toCatalogIds(CHECK_IDS));
  for (const f of r.findings) assert.ok(declared.has(f.checkId), f.checkId);
  for (const f of r.findings) assert.ok(catalogItem(f.checkId), `${f.checkId} is in the catalogue`);
  assert.equal(r.checksRun, CHECK_IDS.length);
});

test("second leaky web app: finds the new code checks", async () => {
  const osv = (async () =>
    new Response(JSON.stringify({ results: [{}, { vulns: [{ id: "GHSA-test" }] }, {}] }))) as unknown as typeof fetch;
  const r = await scanRepository(fixture("leaky-web-2"), { network: true, fetch: osv });
  const found = ids(r);
  for (const id of ["DAT-08", "AUT-02", "DAT-06", "SUP-01", "AUT-05", "CST-02", "PRV-05", "PRV-25", "PRV-26", "PRV-30", "CKS-12", "CKS-16", "CKS-20", "LGL-07", "PAY-03", "PAY-14", "MKT-04", "MKT-06", "MKT-15", "ACC-02", "ACC-03", "UGC-03", "UGC-07", "IPL-03"]) {
    assert.ok(found.has(id), `expected ${id}, got ${[...found].sort().join(", ")}`);
  }
  assert.ok(!found.has("PRV-01") && !found.has("PRV-11"), "privacy page and delete account exist");
  const chatFinding = r.findings.find((f) => f.checkId === "CKS-16");
  assert.ok(chatFinding, "expected CKS-16 finding");
  for (const widget of ["Intercom", "Freshchat", "Olark", "Gorgias", "Help Scout Beacon"]) {
    assert.ok(chatFinding.title.includes(widget), `expected CKS-16 to name ${widget}, got: ${chatFinding.title}`);
  }
  const embedFinding = r.findings.find((f) => f.checkId === "CKS-20");
  assert.ok(embedFinding, "expected CKS-20 finding");
  for (const embed of ["YouTube videos", "Spotify embeds", "SoundCloud embeds", "TikTok embeds", "Loom videos", "Figma embeds", "CodePen embeds"]) {
    assert.ok(embedFinding.detail.includes(embed), `expected CKS-20 to name ${embed}, got: ${embedFinding.detail}`);
  }
});

test("no network means no vulnerability lookup", async () => {
  const r = await scanRepository(fixture("leaky-web-2"));
  assert.ok(!ids(r).has("SUP-01"));
});

test("phone app: finds app store issues", async () => {
  const found = ids(await scanRepository(fixture("mobile-app")));
  for (const id of ["APP-01", "APP-04", "APP-06", "APP-08", "APP-10", "APP-11", "APP-13", "APP-22"]) {
    assert.ok(found.has(id), `expected ${id}, got ${[...found].sort().join(", ")}`);
  }
  assert.ok(!found.has("PRV-01"), "phone apps get APP-01 instead of PRV-01");
});

test("misc app: children, health, licences, extension, payments", async () => {
  const found = ids(await scanRepository(fixture("misc-app")));
  for (const id of ["PAY-22", "AIX-21", "KID-02", "SCT-02", "IPL-02", "IPL-04", "IPL-05", "APP-26", "CKS-18"]) {
    assert.ok(found.has(id), `expected ${id}, got ${[...found].sort().join(", ")}`);
  }
});

test("builders: spots the AI tool an app was made with", async () => {
  const { detectBuilders } = await import("../src/scanner/builders");
  const ctx = (files: Record<string, string>, deps: Record<string, string> = {}) =>
    ({ files: Object.entries(files).map(([path, content]) => ({ path, content })), allPaths: Object.keys(files), packageJson: { dependencies: deps } }) as never;
  assert.deepEqual(detectBuilders(ctx({ "package.json": "{}" }, { "lovable-tagger": "1" })), ["Lovable"]);
  assert.deepEqual(detectBuilders(ctx({ ".cursor/rules/x.mdc": "", "CLAUDE.md": "" })), ["Cursor", "Claude Code"]);
  assert.deepEqual(detectBuilders(ctx({ "index.html": "<p>made with bolt.new</p>" })), ["Bolt"]);
  assert.deepEqual(detectBuilders(ctx({ "src/app.ts": "lovable.app" })), [], "only looks in config and docs for text");
});
