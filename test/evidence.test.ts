import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { loadRepository } from "../src/scanner/files";
import { scanContext } from "../src/scanner";
import { runEvidence, EVIDENCE_IDS } from "../src/evidence";
import { resolveResults, tally } from "../src/coverage";
import { CATALOG as BASELINE } from "../src/lib/catalog";

test("no evidence gives a 'no evidence found' result, a note in docs clears it", async () => {
  const ctx = await loadRepository(path.join(import.meta.dirname, "fixtures", "clean-app"));
  const s = await scanContext(ctx);
  const r1 = runEvidence(s.corpus, s.profile, ["PRV-21", "MON-01", "IPL-12"]);
  assert.deepEqual(r1.findings.map((f) => f.checkId).sort(), ["IPL-12", "MON-01", "PRV-21"]);
  assert.ok(r1.findings.every((f) => f.noEvidence));
  const withNotes = { ...s.corpus, docs: "docs/compliance.md\nBreach plan: we notify the ICO within 72 hours.\nMON-01: daily Supabase backups, restore tested in May.\nIPL-12 built alone." };
  const r2 = runEvidence(withNotes, s.profile, ["PRV-21", "MON-01", "IPL-12"]);
  assert.deepEqual(r2.findings, []);
  assert.deepEqual(r2.ran.sort(), ["IPL-12", "MON-01", "PRV-21"]);
});

test("with code, live, lookups, AI and evidence, every applicable check has a real result", async () => {
  const ctx = await loadRepository(path.join(import.meta.dirname, "fixtures", "deep-app"));
  const s = await scanContext(ctx);
  const open = BASELINE.map((b) => b.id).filter((id) => !s.ran.includes(id));
  const ev = runEvidence(s.corpus, s.profile, open);
  const findings = [...s.findings, ...ev.findings.map((f) => ({ ...f, source: "evidence" }))];
  const results = resolveResults({ profile: s.profile, ran: new Set([...s.ran, ...ev.ran]), liveOnly: new Set(), liveRan: true, findings });
  const t = tally(results);
  assert.equal(t.pending, 0, "nothing left unchecked");
  assert.ok(t.no_evidence > 0 && t.issue > 0 && t.na > 0 && t.clear > 0);
  assert.equal(t.issue + t.no_evidence + t.clear + t.na + t.needs_site, BASELINE.length);
  assert.ok(EVIDENCE_IDS.length >= 39);
});
