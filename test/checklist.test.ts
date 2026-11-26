import assert from "node:assert/strict";
import { test } from "node:test";
import { BASELINE } from "../src/lib/baseline-data";
import { AUTOMATED_TOTAL, toConfirm } from "../src/lib/checklist";
import { LIVE_CHECK_IDS } from "../src/live/ids";
import { QUESTION_CHECK_IDS } from "../src/lib/questions";
import { CHECK_IDS } from "../src/scanner";

const busy = { where: ["uk", "eu", "us"], based: "uk", charge: "subscription", ugc: "yes", kids: "possible", marketing: ["email"], ai: "yes", sector: ["health", "money", "hiring"] };

test("baseline has all 323 checks with unique IDs", () => {
  assert.equal(BASELINE.length, 323);
  assert.equal(new Set(BASELINE.map((b) => b.id)).size, 323);
});

test("every check is automated, on the checklist, or a sector the app isn't in", () => {
  const automated = new Set([...CHECK_IDS, ...LIVE_CHECK_IDS, ...QUESTION_CHECK_IDS]);
  const listed = new Set(toConfirm(busy, { mobile: true }).map((i) => i.id));
  const unexplained = BASELINE.filter(
    (b) => !automated.has(b.id) && !listed.has(b.id) && !b.id.startsWith("SCT") && b.id !== "SEC-33",
  );
  assert.deepEqual(unexplained.map((b) => b.id), []);
  assert.equal(AUTOMATED_TOTAL, BASELINE.filter((b) => automated.has(b.id)).length);
});

test("checklist hides areas that don't apply", () => {
  const simple = toConfirm({ where: ["uk"], based: "uk", charge: "no", ugc: "no", kids: "no", marketing: ["none"], ai: "no", sector: ["none"] }, {});
  const prefixes = new Set(simple.map((i) => i.id.slice(0, 3)));
  for (const p of ["PAY", "MKT", "KID", "UGC", "AIX", "APP", "SCT"]) assert.ok(!prefixes.has(p), p);
  assert.ok(!simple.some((i) => /^(US|EU):/.test(i.check)), "no US or EU-only items for a UK-only app");
  assert.ok(!simple.some((i) => ["SEC-30", "ACC-19", "SEC-33"].includes(i.id)), "no phone or hardware items for a web app");
  assert.ok(simple.length < toConfirm(busy, {}).length);
});
