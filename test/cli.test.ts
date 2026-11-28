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
  const head = clean.stdout.split("What the quick check found")[0];
  assert.match(head, /\d+ of \d+ checks not run yet/, "the report opens with what's still unchecked");
  assert.match(head, /breachflag\.com\/\?ref=cli/, "and the personal link, before the issues");
  assert.match(head, /still in your Git history/, "a found key gets the history tip");
  assert.match(clean.stdout, /\d+ checks still to run, free: https:\/\/breachflag\.com/, "and closes with it");
  assert.match(clean.stdout, /breachflag\.com\/\?ref=cli/);
  assert.equal(json.fullScan.checksTotal > json.fullScan.checksRun, true);
});

test("cli: a missing folder is a clear error", () => {
  const out = spawnSync("node", [cli, "no/such/folder"], { encoding: "utf8" });
  assert.equal(out.status, 2);
  assert.match(out.stderr, /isn't a folder/);
});

test("cli: finds the GitHub repo from .git/config, https or ssh, from a subfolder", async () => {
  const { mkdtemp, mkdir, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const root = await mkdtemp(path.join(tmpdir(), "bf-"));
  await mkdir(path.join(root, ".git"));
  await mkdir(path.join(root, "web"));
  process.env.BREACHFLAG_CLI_NO_RUN = "1";
  const { githubRepo, fullScanUrl } = await import("../packages/cli/src/cli");
  await writeFile(path.join(root, ".git", "config"), '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/sam/habit-app.git\n');
  assert.equal(await githubRepo(path.join(root, "web")), "sam/habit-app");
  await writeFile(path.join(root, ".git", "config"), '[remote "origin"]\n\turl = git@github.com:sam/habit.app\n');
  assert.equal(await githubRepo(root), "sam/habit.app");
  await writeFile(path.join(root, ".git", "config"), '[remote "origin"]\n\turl = https://gitlab.com/sam/x.git\n');
  assert.equal(await githubRepo(root), null);
  assert.equal(
    fullScanUrl({ repo: "sam/habit-app", issues: 24, high: 12, ran: 279, total: 442 }),
    "https://breachflag.com/?ref=cli&repo=sam/habit-app&issues=24&high=12&ran=279&total=442",
  );
});
