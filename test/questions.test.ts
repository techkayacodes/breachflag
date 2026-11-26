import assert from "node:assert/strict";
import { test } from "node:test";
import { notApplicable, questionFindings, step1Complete, step2Questions, QUESTION_CHECK_IDS } from "../src/lib/questions";

const step1 = { where: ["uk", "us"], based: "uk", charge: "subscription", ugc: "yes", kids: "possible", marketing: ["email"], ai: "yes", sector: ["health"] };

test("step 1 must be fully answered", () => {
  assert.ok(!step1Complete({ where: ["uk"] }));
  assert.ok(step1Complete(step1));
  assert.ok(!step1Complete({ ...step1, marketing: [] }));
});

test("follow-ups depend on step 1", () => {
  const all = step2Questions(step1).map((q) => q.id);
  for (const id of ["dpa", "breach", "renewal_reminder", "optin", "ugc_risk", "kids_assessment", "ai_settings"]) assert.ok(all.includes(id), id);
  const simple = step2Questions({ where: ["us"], based: "us", charge: "no", ugc: "no", kids: "no", marketing: ["none"], ai: "no", sector: ["none"] }).map((q) => q.id);
  for (const id of ["dpa", "renewal_reminder", "optin", "ugc_risk", "kids_assessment", "ai_settings"]) assert.ok(!simple.includes(id), id);
  assert.ok(simple.length <= 6, `a simple app gets few questions, got ${simple.length}`);
});

test("answers become findings, and good answers become none", () => {
  const bad = questionFindings({ ...step1, dpa: "no", breach: "unsure", optin: "no", builders: "unsigned", employer: "yes", ai_decisions: "yes" });
  const ids = new Set(bad.map((f) => f.checkId));
  for (const id of ["PRV-13", "PRV-21", "MKT-01", "IPL-12", "IPL-13", "PRV-24", "SCT-04"]) assert.ok(ids.has(id), id);
  assert.match(bad.find((f) => f.checkId === "PRV-21")!.detail, /not sure/);
  const good = questionFindings({ ...step1, sector: ["none"], dpa: "yes", breach: "yes", optin: "yes", builders: "just_me", employer: "no" });
  assert.deepEqual(good, []);
  for (const f of bad) assert.ok(QUESTION_CHECK_IDS.includes(f.checkId), f.checkId);
});

test("questions not asked can't create findings", () => {
  // No marketing, so an old 'optin: no' answer is ignored.
  const f = questionFindings({ ...step1, marketing: ["none"], optin: "no" });
  assert.ok(!f.some((x) => x.checkId === "MKT-01"));
});

test("rules that don't apply are hidden", () => {
  const hide = notApplicable({ ...step1, where: ["uk", "eu"], charge: "no", marketing: ["none"], kids: "no" });
  for (const id of ["PRV-29", "PRV-30", "LGL-10", "MKT-04", "KID-02"]) assert.ok(hide.has(id), id);
  assert.equal(notApplicable(step1).has("PRV-30"), false, "US users keep US rules");
});
