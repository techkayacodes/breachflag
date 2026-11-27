import { test } from "node:test";
import assert from "node:assert/strict";
import { runLookups, identifiersFrom } from "../src/lookups";
import { detectProfile } from "../src/coverage/profile";
import type { RepoContext } from "../src/scanner/types";

const ctx = (files: Record<string, string>): RepoContext => ({
  files: Object.entries(files).map(([path, content]) => ({ path, content })),
  allPaths: Object.keys(files),
  lockPackages: [],
  options: {},
});

const fakeFetch = (routes: Record<string, { status?: number; body: string }>) =>
  (async (input: string | URL | Request) => {
    const url = String(input);
    const hit = Object.entries(routes).find(([k]) => url.startsWith(k));
    if (!hit) return new Response("nope", { status: 404 });
    return new Response(hit[1].body, { status: hit[1].status ?? 200 });
  }) as typeof fetch;

test("finds dangling subdomains, lapsed ICO registration and app store issues", async () => {
  const c = ctx({
    "app.json": JSON.stringify({ expo: { ios: { bundleIdentifier: "com.acme.app" }, android: { package: "com.acme.app" } } }),
    "src/app/page.tsx": "<footer>ICO registration number ZB123456. Chat with friends. createUser(); auth.signUp()</footer>",
  });
  const ids = identifiersFrom(c, "", "https://acme.example");
  assert.deepEqual(ids.icoRefs, ["ZB123456"]);
  const profile = { ...detectProfile(c), ugc: true, accounts: true };
  const r = await runLookups(ids, profile, {
    allowPrivate: true,
    resolveCname: async (host) => (host === "docs.acme.example" ? ["acme.github.io"] : []),
    fetch: fakeFetch({
      "https://docs.acme.example/": { status: 404, body: "There isn't a GitHub Pages site here." },
      "https://ico.org.uk/ESDWebPages/Entry/ZB123456": { body: "Registration reference ZB123456 Registration expires 01 January 2024" },
      "https://itunes.apple.com/lookup": { body: JSON.stringify({ results: [{ trackContentRating: "4+", description: "The best ChatGPT app", sellerName: "Jo Bloggs", sellerUrl: "https://broken.acme.example/" }] }) },
      "https://broken.acme.example/": { status: 500, body: "error" },
      "https://play.google.com/store/apps/datasafety": { body: "Data safety. No data collected. No data shared with third parties." },
    }),
  });
  const got = new Set(r.findings.map((f) => f.checkId));
  for (const id of ["SEC-31", "PRV-18", "APP-15", "APP-18", "APP-21", "APP-23", "APP-03"]) assert.ok(got.has(id), `expected ${id}, got ${[...got]}`);
  for (const id of ["SEC-31", "PRV-18", "APP-15", "APP-03"]) assert.ok(r.ran.includes(id));
});

test("lookups that can't reach anything don't claim to have run", async () => {
  const c = ctx({ "src/app/page.tsx": "<p>hello</p>" });
  const r = await runLookups(identifiersFrom(c), detectProfile(c), { fetch: fakeFetch({}), resolveCname: async () => [] });
  assert.deepEqual(r.ran, []);
  assert.equal(r.findings.length, 0);
});
