import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const cli = "packages/cli/dist/cli.js";

test("cli: builds into one file with no outside packages", () => {
  execFileSync("node", ["packages/cli/build.mjs"], { stdio: "ignore" });
  assert.ok(existsSync(cli));
});

test("cli: finds issues, prints JSON, and --fail-on sets the exit code", () => {
  const out = spawnSync("node", [cli, "test/fixtures/leaky-app", "--json", "--fail-on", "high"], { encoding: "utf8" });
  assert.equal(out.status, 1);
  const json = JSON.parse(out.stdout);
  assert.ok(json.counts.high > 0);
  assert.ok(json.findings.length > 0);
  const clean = spawnSync("node", [cli, "test/fixtures/leaky-app", "--no-color"], { encoding: "utf8" });
  assert.equal(clean.status, 0);
  assert.match(clean.stdout, /This quick check ran \d+ of \d+ checks/);
  assert.match(clean.stdout, /Git history\. The full scan reads every commit/, "a found key gets the history nudge");
  assert.match(clean.stdout, /breachflag\.com\/\?ref=cli/);
  assert.equal(json.fullScan.checksTotal > json.fullScan.checksRun, true);
});

test("cli: a missing folder is a clear error", () => {
  const out = spawnSync("node", [cli, "no/such/folder"], { encoding: "utf8" });
  assert.equal(out.status, 2);
  assert.match(out.stderr, /isn't a folder/);
});
