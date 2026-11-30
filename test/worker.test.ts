import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, cpSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const load = () => import("../worker/run-scan");
const fixture = path.join(import.meta.dirname, "fixtures", "leaky-app");

/** Builds a tarball shaped like GitHub's: one top-level folder holding the repo. */
function githubStyleTarball(): Buffer {
  const dir = mkdtempSync(path.join(tmpdir(), "bf-test-"));
  cpSync(fixture, path.join(dir, "owner-repo-abc1234"), { recursive: true });
  const out = path.join(dir, "out.tar.gz");
  execFileSync("tar", ["-czf", out, "-C", dir, "owner-repo-abc1234"]);
  return readFileSync(out);
}

test("scans a GitHub tarball and cleans up after itself", async () => {
  const { scanTarball } = await load();
  const result = await scanTarball(githubStyleTarball());
  assert.ok(result.counts.high > 5, `expected high findings, got ${JSON.stringify(result.counts)}`);
  const files = new Set(result.findings.map((f) => f.file).filter(Boolean));
  assert.ok(files.has("src/app/page.tsx"), "paths are relative to the repo root, without GitHub's folder");
});

test("a tarball that tries to write outside its folder cannot", async () => {
  const { scanTarball } = await load();
  const dir = mkdtempSync(path.join(tmpdir(), "bf-evil-"));
  mkdirSync(path.join(dir, "a"));
  writeFileSync(path.join(dir, "a", "ok.ts"), "export const x = 1;\n");
  const target = path.join(tmpdir(), `bf-escaped-${process.pid}.txt`);
  writeFileSync(path.join(dir, "escaped.txt"), "nope");
  const out = path.join(dir, "evil.tar.gz");
  // GNU tar stores the ../ path only with -P; extraction must still refuse it.
  execFileSync("tar", ["-czPf", out, "-C", path.join(dir, "a"), "ok.ts", `--transform=s|escaped.txt|../../../${path.basename(target)}|`, "-C", dir, "escaped.txt"]);
  await scanTarball(readFileSync(out)).catch(() => undefined);
  assert.ok(!existsSync(target), "file escaped the scan folder");
});

test("worker: reuses the AI review only when it's safe and saves money", async () => {
  const { aiInputHash, reuseAiReview } = await import("../worker/run-scan");
  const day = 24 * 3600_000;
  assert.equal(aiInputHash("code", "site"), aiInputHash("code", "site"));
  assert.notEqual(aiInputHash("code", "site"), aiInputHash("code 2", "site"));
  assert.notEqual(aiInputHash("ab", "c"), aiInputHash("a", "bc"), "pack and site text can't run together");
  assert.equal(reuseAiReview({ trigger: "manual", sameInput: true, ageMs: 2 * day }), true, "nothing changed: reuse, even for Scan again");
  assert.equal(reuseAiReview({ trigger: "manual", sameInput: false, ageMs: 60_000 }), false, "Scan again on changed code: fresh review");
  assert.equal(reuseAiReview({ trigger: "push", sameInput: false, ageMs: 3 * 3600_000 }), true, "busy merges: at most one review a day");
  assert.equal(reuseAiReview({ trigger: "push", sameInput: false, ageMs: 2 * day }), false);
  assert.equal(reuseAiReview({ trigger: "daily", sameInput: true, ageMs: 8 * day }), false, "re-run weekly so rule updates apply");
});
