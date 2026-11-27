import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import path from "node:path";
import { after, before, test } from "node:test";

const root = path.join(import.meta.dirname, "fixtures", "live-site");
let server: Server;
let base = "";

before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    // Served from code because .env files are (rightly) never committed.
    if (url.pathname === "/.env") return res.writeHead(200, { "content-type": "text/plain" }).end("SECRET_KEY=abc\n");
    let p = path.join(root, decodeURIComponent(url.pathname));
    if (!p.startsWith(root)) return res.writeHead(400).end();
    if (p.endsWith("/")) p += "index.html";
    try {
      const body = await readFile(p);
      const type = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : "text/plain";
      res.writeHead(200, { "content-type": type }).end(body);
    } catch {
      res.writeHead(404, { "content-type": "text/plain" }).end("not found");
    }
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  const addr = server.address();
  base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}/`;
});
after(() => server.close());

const CHROME = process.env.CHROME_PATH || undefined;
const hasBrowser = Boolean(CHROME) || existsSync(chromium.executablePath());

test("live check finds problems on a bad site", { timeout: 120_000, skip: hasBrowser ? false : "no browser installed" }, async () => {
  const { runLiveCheck } = await import("../src/live/index");
  const r = await runLiveCheck(base, { allowPrivate: true, executablePath: CHROME });
  const ids = new Set(r.findings.map((f) => f.checkId));
  for (const id of ["CKS-01", "CKS-03", "KEY-03", "HST-02", "DAT-18", "MON-04", "PAY-14", "PAY-18", "LGL-01", "LGL-06", "LGL-18", "ACC-01", "ACC-06", "ACC-10", "ACC-11"]) {
    assert.ok(ids.has(id), `expected ${id}, got ${[...ids].sort().join(", ")}`);
  }
  assert.ok(r.passed.includes("PRV-01"), "privacy link was found on the live site");
  for (const id of ["ACC-04", "ACC-09", "ACC-13", "ACC-17", "PAY-06", "PAY-25", "PRV-31", "PRV-02"]) {
    assert.ok(ids.has(id), `expected deeper live check ${id}, got ${[...ids].sort().join(", ")}`);
  }
  assert.ok(r.pages.some((p) => p.includes("/pricing/")) && r.pages.some((p) => p.includes("/signup/")), "visits pricing and sign-up");
  assert.ok(r.ran.includes("PRV-02"), "re-runs policy text checks on the live privacy page");
  for (const f of r.findings) {
    assert.ok(!/sk_live_\w{16,}/.test(f.evidence ?? ""), "never shows a full secret");
  }
});

test("Supabase probe counts rows without downloading them", async () => {
  const { supabaseProbe } = await import("../src/live/probes");
  const realFetch = globalThis.fetch;
  const seen: { method: string; url: string }[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    seen.push({ method: init?.method ?? "GET", url });
    if (url.endsWith("/rest/v1/")) return new Response(JSON.stringify({ paths: { "/": {}, "/profiles": {}, "/products": {}, "/rpc/do_thing": {} } }));
    if (url.includes("/profiles")) return new Response(null, { status: 206, headers: { "content-range": "0-0/42" } });
    if (url.includes("/products")) return new Response(null, { status: 200, headers: { "content-range": "*/0" } });
    return new Response(null, { status: 404 });
  }) as typeof fetch;
  try {
    const jwt = (o: object) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(o)).toString("base64url")}.c2lnbmF0dXJlc2lnbmF0dXJl`;
    const bundle = `const u="https://abcdefghijklmnopqrst.supabase.co";const k="${jwt({ role: "anon", iss: "supabase" })}";`;
    const r = await supabaseProbe([bundle], { allowPrivate: true });
    assert.equal(r.findings.length, 1);
    assert.match(r.findings[0].detail, /profiles \(42 rows\)/);
    assert.doesNotMatch(r.findings[0].detail, /products/);
    const tableCalls = seen.filter((s) => s.url.includes("/rest/v1/") && !s.url.endsWith("/rest/v1/"));
    assert.ok(tableCalls.every((s) => s.method === "HEAD"), "only HEAD requests to tables");
    assert.ok(!seen.some((s) => s.url.includes("rpc/")), "never calls functions");
  } finally {
    globalThis.fetch = realFetch;
  }
});
