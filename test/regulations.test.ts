import assert from "node:assert/strict";
import { test } from "node:test";
import { isRecent, mainText, parseFeed } from "../src/lib/regulations/feed";
import { affects, clean, crossCheck, judgeClaims, slugify, validAreas, type UpdateSource } from "../src/lib/regulations/gate";
import { trustedHost } from "../src/lib/regulations/sources";

const ico: UpdateSource = { title: "a", url: "https://www.gov.uk/a", publisher: "ICO", official: true };
const ec: UpdateSource = { title: "b", url: "https://digital-strategy.ec.europa.eu/b", publisher: "European Commission", official: true };
const news: UpdateSource = { title: "c", url: "https://techcrunch.com/c", publisher: "TechCrunch", official: false };

test("rule changes: parses RSS and Atom", () => {
  const rss = `<rss><channel><item><title><![CDATA[New cookie rules &amp; fines]]></title><link>https://x.gov/a</link><pubDate>Tue, 24 Nov 2026 07:00:00 -0500</pubDate><description>&lt;p&gt;Hello&lt;/p&gt;</description></item></channel></rss>`;
  const [r] = parseFeed(rss);
  assert.equal(r.title, "New cookie rules & fines");
  assert.equal(r.url, "https://x.gov/a");
  assert.equal(r.snippet, "Hello");
  const atom = `<feed><entry><title>AI Act guidance</title><link rel="alternate" href="https://y.eu/b"/><updated>2026-11-26T07:00:26+00:00</updated><summary>S</summary></entry></feed>`;
  const [a] = parseFeed(atom);
  assert.equal(a.url, "https://y.eu/b");
  assert.equal(a.published, "2026-11-26T07:00:26+00:00");
  assert.ok(isRecent(a, new Date("2026-12-01T00:00:00Z"), 14));
  assert.ok(!isRecent(a, new Date("2027-01-01T00:00:00Z"), 14));
});

test("rule changes: cross-check needs two publishers and an official source", () => {
  assert.equal(crossCheck([ico], true).ok, false);
  assert.equal(crossCheck([ico, { ...ico, url: "https://www.gov.uk/z" }], true).ok, false); // same publisher twice
  assert.equal(crossCheck([news, { ...news, publisher: "The Verge" }], true).ok, false); // no official
  assert.equal(crossCheck([ico, news], false).ok, false); // checker didn't agree
  assert.equal(crossCheck([ico, news], true).ok, true);
});

test("rule changes: every claim must be backed, with an official source, across two publishers", () => {
  const src = [ico, news];
  assert.equal(judgeClaims({ all_supported: true, claims: [{ claim: "x", supported_by: [1, 2] }] }, src), true);
  assert.equal(judgeClaims({ all_supported: false, claims: [{ claim: "x", supported_by: [1, 2] }] }, src), false);
  assert.equal(judgeClaims({ all_supported: true, claims: [{ claim: "x", supported_by: [1] }] }, src), false); // one publisher
  assert.equal(judgeClaims({ all_supported: true, claims: [{ claim: "x", supported_by: [1, 2] }, { claim: "y", supported_by: [2] }] }, src), false); // y only in news
  assert.equal(judgeClaims({ all_supported: true, claims: [{ claim: "x", supported_by: [1, 2] }, { claim: "y", supported_by: [] }] }, src), false);
  assert.equal(judgeClaims({ all_supported: true, claims: [{ claim: "x", supported_by: [1, 9] }] }, src), false); // out of range ignored
  assert.equal(judgeClaims({ all_supported: true, claims: [{ claim: "x", supported_by: [1] }, { claim: "y", supported_by: [2, 1] }] }, [ico, ec]), true);
  assert.equal(judgeClaims(null, src), false);
});

test("rule changes: affects your software only when a check in that area applied", () => {
  const results = { "PRV-01": "issue", "CKS-02": "clear", "KID-01": "na" };
  assert.equal(affects(["PRV"], results), true);
  assert.equal(affects(["CKS"], results), true);
  assert.equal(affects(["KID"], results), false);
  assert.equal(affects([], results), false);
  assert.equal(affects(["PRV"], {}), null);
  assert.equal(affects(["PRV"], null), null);
});

test("rule changes: tidy text, valid areas, slugs and trusted hosts", () => {
  assert.equal(clean("New rule — applies now", 100), "New rule, applies now");
  assert.deepEqual(validAreas(["prv", "PRV", "XYZ", 3]), ["PRV"]);
  assert.equal(slugify("EU AI Act: new guidance!", "2026-12-01"), "2026-12-eu-ai-act-new-guidance");
  assert.equal(trustedHost("https://www.ftc.gov/news/x")?.publisher, "FTC");
  assert.equal(trustedHost("https://evil.example.com/ftc.gov"), undefined);
});

test("rule changes: the daily job publishes only what passes the cross-check", async () => {
  const { runRegulationUpdates } = await import("../worker/regulations");
  const inserted: Record<string, unknown[]> = { regulation_updates: [], regulation_runs: [] };
  const chain = (rows: unknown[]) => {
    const q = {
      select: () => q, order: () => q, limit: () => q, gte: () => q, eq: () => q,
      maybeSingle: async () => ({ data: rows[0] ?? null }),
      then: (r: (v: { data: unknown[] }) => unknown) => Promise.resolve({ data: rows }).then(r),
    };
    return q;
  };
  const db = {
    from: (t: string) => ({
      ...chain([]),
      insert: async (row: unknown) => (inserted[t].push(row), { error: null }),
      upsert: async (row: unknown) => (inserted[t].push(row), { error: null }),
    }),
  };
  const official = `<rss><channel><item><title>ICO publishes new cookie consent rules</title><link>https://www.gov.uk/government/news/cookies</link><pubDate>Mon, 30 Nov 2026 09:00:00 +0000</pubDate></item></channel></rss>`;
  const news = `<rss><channel><item><title>UK regulator tightens cookie consent</title><link>https://techcrunch.com/2026/11/30/cookies</link><pubDate>Mon, 30 Nov 2026 10:00:00 +0000</pubDate></item></channel></rss>`;
  let aiCall = 0;
  const answers = [
    { changes: [{ headline: "Cookies", item_ids: [1, 2] }] },
    { relevant: true, title: "UK cookie consent rules tightened", summary: "The ICO says sites must get consent before non-essential cookies — new guidance.", region: "UK", areas: ["CKS", "BAD"], effective_on: null },
    { claims: [{ claim: "ICO tightened cookie rules", supported_by: [1, 2] }], all_supported: true },
  ];
  const fakeFetch = (async (url: string) => {
    if (url.includes("openai.com")) {
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answers[aiCall++]) } }] }));
    }
    if (url.includes("information-commissioner")) return new Response(official);
    if (url.includes("techcrunch.com/category")) return new Response(news);
    if (url.includes("gov.uk/government/news/cookies") || url.includes("techcrunch.com/2026")) return new Response("<p>" + "The ICO says consent is needed before cookies. ".repeat(20) + "</p>");
    return new Response("nope", { status: 404 });
  }) as typeof fetch;

  const n = await runRegulationUpdates(db as never, { fetch: fakeFetch, now: new Date("2026-12-01T09:00:00Z"), env: { OPENAI_API_KEY: "k" } });
  assert.equal(n, 1);
  const row = inserted.regulation_updates[0] as { status: string; areas: string[]; summary: string; sources: UpdateSource[] };
  assert.equal(row.status, "published");
  assert.deepEqual(row.areas, ["CKS"]);
  assert.ok(!row.summary.includes("—"));
  assert.equal(row.sources.length, 2);
  assert.equal(inserted.regulation_runs.length, 1);
  assert.ok((row as unknown as { check_notes: unknown }).check_notes, "checker notes are saved");
});

test("rule changes: countdowns, coming up vs latest, and the banner pick", async () => {
  const { withCountdown, splitUpcoming, pickBanner } = await import("../src/lib/regulations/gate");
  const base = { summary: "s", region: "UK", areas: [], sources: [] };
  const now = new Date("2026-12-01T15:00:00Z");
  const items = withCountdown(
    [
      { ...base, slug: "old", title: "Old", published_on: "2026-10-01", effective_on: null },
      { ...base, slug: "fresh", title: "Fresh", published_on: "2026-11-28", effective_on: "2026-11-01" },
      { ...base, slug: "far", title: "Far", published_on: "2026-09-01", effective_on: "2027-08-02" },
      { ...base, slug: "soon", title: "Soon", published_on: "2026-09-02", effective_on: "2026-12-11" },
    ],
    now,
  );
  assert.deepEqual(items.map((i) => i.days_until), [null, null, 244, 10]);
  const { upcoming, latest } = splitUpcoming(items);
  assert.deepEqual(upcoming.map((i) => i.slug), ["soon", "far"]);
  assert.deepEqual(latest.map((i) => i.slug), ["fresh", "old"]);
  assert.deepEqual(pickBanner(items, now), { kind: "upcoming", item: items[3] });
  const noSoon = items.filter((i) => i.slug !== "soon");
  assert.equal(pickBanner(noSoon, now)?.item.slug, "fresh");
  assert.equal(pickBanner(noSoon, now)?.kind, "new");
  assert.equal(pickBanner(noSoon.filter((i) => i.slug !== "fresh"), now), null);
});

test("rule changes: uses the feed's full post and a page's main content", () => {
  const rss = `<rss><channel><item><title>T</title><link>https://x.gov/a</link><description>Short</description><content:encoded><![CDATA[<p>${"Full post text. ".repeat(40)}</p>]]></content:encoded></item></channel></rss>`;
  const [r] = parseFeed(rss);
  assert.equal(r.snippet, "Short");
  assert.ok(r.content.startsWith("Full post text.") && r.content.length > 400);
  const page = `<html><body><nav>Menu Home About</nav><article><p>${"The rule applies from 2027. ".repeat(20)}</p></article><footer>Cookies</footer></body></html>`;
  const text = mainText(page);
  assert.ok(text.startsWith("The rule applies"));
  assert.ok(!text.includes("Menu Home"));
  assert.equal(mainText("<html><body><p>tiny</p></body></html>"), "tiny");
});
