import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadRepository } from "../src/scanner/files";
import { scanContext } from "../src/scanner";

test("deeper code checks find what they should", async () => {
  const ctx = await loadRepository(path.join(import.meta.dirname, "fixtures", "deep-app"));
  const s = await scanContext(ctx);
  const ids = new Set(s.findings.map((f) => f.checkId));
  const expected = [
    "PRV-09", "PRV-12", "PRV-36", "PRV-38", "LGL-08", "LGL-09", "LGL-11",
    "DAT-09", "AUT-04", "AIS-02", "PAY-01", "PAY-16", "PAY-21", "PAY-24", "PAY-25", "PAY-07", "PAY-09",
    "AIX-10", "AIX-11", "AIX-16", "ACC-04", "ACC-05", "ACC-09", "ACC-13", "CKS-07", "CKS-26",
  ];
  const missing = expected.filter((id) => !ids.has(id));
  assert.deepEqual(missing, [], `missing: ${missing.join(", ")}`);
  for (const id of ["PRV-09", "LGL-08", "DAT-09"]) assert.ok(s.ran.includes(id));
});

test("policy checks only count as run when there's a policy", async () => {
  const ctx = await loadRepository(path.join(import.meta.dirname, "fixtures", "router-app"));
  const s = await scanContext(ctx);
  assert.ok(!s.ran.includes("PRV-09") || s.findings.some((f) => f.checkId === "PRV-09") || ctx.files.some((f) => /privacy/i.test(f.path)));
});
