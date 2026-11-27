import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { scanRepository } from "../src/scanner";
import { catalogItem } from "../src/lib/catalog";

test("security checks find what they should on an insecure app", async () => {
  const r = await scanRepository(path.join(import.meta.dirname, "fixtures", "insecure-app"));
  const ids = new Set(r.findings.map((f) => f.checkId));
  const expected = [
    "DAT-02", "DAT-03", "DAT-04", "DAT-05", "DAT-07", "DAT-11", "DAT-17", "DAT-19", "DAT-22", "DAT-23", "PMT-06",
    "KEY-10", "KEY-14", "AUT-06", "AUT-07", "AUT-10", "AUT-11", "AUT-14", "SUP-05",
    "CST-01", "CST-03", "CST-04", "CST-07", "CST-08", "CST-12", "CST-13", "CST-18", "CST-20", "CST-23",
    "AIS-03", "PMT-03", "PMT-04", "PMT-05", "PMT-08", "PMT-11",
    "ABU-01", "ABU-03", "ABU-09", "SUP-02", "SUP-07", "MON-06", "MON-08",
  ];
  const missing = expected.filter((id) => !ids.has(id));
  assert.deepEqual(missing, [], `missing: ${missing.join(", ")}`);
  for (const f of r.findings) assert.ok(catalogItem(f.checkId), `${f.checkId} is a catalogue check`);
  for (const f of r.findings) assert.doesNotMatch(`${f.title} ${f.detail} ${f.fix}`, /—/, f.checkId);
});

test("repository facts: public repo and unprotected branch", async () => {
  const { repoFindings } = await import("../worker/run-scan");
  const r = repoFindings({ private: false, protected: false, branch: "main" }, { accounts: true, payments: false });
  assert.deepEqual(r.findings.map((f) => f.checkId).sort(), ["KEY-15", "SUP-08"]);
  assert.deepEqual(repoFindings({ private: true, protected: null, branch: "main" }, { accounts: true, payments: true }).ran, ["KEY-15"]);
});
