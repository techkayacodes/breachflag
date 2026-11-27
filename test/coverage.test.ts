import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadRepository } from "../src/scanner/files";
import { detectProfile, resolveResults, tally } from "../src/coverage";
import { BASELINE } from "../src/lib/baseline-data";
import { CHECK_IDS, scanContext } from "../src/scanner";
import { LIVE_CHECK_IDS } from "../src/live/ids";

const fixture = (n: string) => path.join(import.meta.dirname, "fixtures", n);

test("every one of the 323 checks gets exactly one result", async () => {
  const ctx = await loadRepository(fixture("leaky-app"));
  const scan = await scanContext(ctx);
  const results = resolveResults({
    profile: scan.profile,
    ran: new Set(CHECK_IDS),
    liveOnly: new Set(LIVE_CHECK_IDS.filter((id) => !CHECK_IDS.includes(id))),
    liveRan: false,
    findings: scan.findings,
  });
  assert.equal(Object.keys(results).length, BASELINE.length);
  const t = tally(results);
  assert.equal(Object.values(t).reduce((a, b) => a + b, 0), 323);
  for (const f of scan.findings) assert.equal(results[f.checkId], "issue", f.checkId);
});

test("profile detection drives what applies", async () => {
  const ctx = await loadRepository(fixture("leaky-app"));
  const p = detectProfile(ctx);
  const bare = { ...p, payments: false, subscriptions: false, kids: false, ugc: false, ai: false, mobile: false, sectors: [] };
  const r = resolveResults({ profile: bare, ran: new Set(), liveOnly: new Set(), liveRan: false, findings: [] });
  assert.equal(r["PAY-07"], "na");
  assert.equal(r["KID-03"], "na");
  assert.equal(r["APP-02"], "na");
  assert.equal(r["SCT-14"], "na");
  assert.notEqual(r["PRV-01"], "na", "privacy policy applies to every app");
});
