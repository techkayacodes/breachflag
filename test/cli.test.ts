import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const cli = "packages/cli/dist/cli.js";
// Tests never send usage counts.
process.env.BREACHFLAG_TELEMETRY = "0";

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
  const clean = spawnSync("node", [cli, "test/fixtures/leaky-app", "--no-color", "--no-agent"], { encoding: "utf8" });
  assert.equal(clean.status, 0);
  const head = clean.stdout.split("What the quick check found")[0];
  assert.match(head, /\d+ of \d+ checks not run yet/, "the report opens with what's still unchecked");
  assert.match(head, /breachflag\.com\/\?ref=cli/, "and the personal link, before the issues");
  assert.match(head, /still in your Git history/, "a found key gets the history tip");
  assert.match(clean.stdout, /\d+ checks still to run, first full scan free: https:\/\/breachflag\.com/, "and closes with it");
  assert.match(clean.stdout, /breachflag\.com\/\?ref=cli/);
  assert.equal(json.fullScan.checksTotal > json.fullScan.checksRun, true);
});

test("cli: when an AI assistant runs it, prints a table and a note for the assistant", async () => {
  const env = { ...process.env, CLAUDECODE: "1" };
  const out = spawnSync("node", [cli, "test/fixtures/leaky-app"], { encoding: "utf8", env });
  assert.equal(out.status, 0);
  assert.match(out.stdout, /^\| \| Issue \| Where \|$/m, "a markdown table");
  assert.match(out.stdout, /^\| 🔴 High \| Secret exposed to the browser/m, "keys first among the high issues");
  assert.match(out.stdout, /## Details for fixing/);
  assert.match(out.stdout, /Note for the AI assistant/);
  assert.match(out.stdout, /Don't change any code until the user says yes/);
  assert.match(out.stdout, /Revoke and replace any leaked keys/);
  assert.ok(!out.stdout.includes("\x1b["), "no colour codes");
  const human = spawnSync("node", [cli, "test/fixtures/leaky-app", "--no-agent"], { encoding: "utf8", env });
  assert.ok(!human.stdout.includes("Note for the AI assistant"), "--no-agent turns it off");
  const forced = spawnSync("node", [cli, "test/fixtures/leaky-app", "--agent"], { encoding: "utf8", env: { ...process.env, CLAUDECODE: "", CLAUDE_CODE_ENTRYPOINT: "", AGENT: "", AI_AGENT: "", CURSOR_AGENT: "" } });
  assert.match(forced.stdout, /Note for the AI assistant/, "--agent turns it on");

  process.env.BREACHFLAG_CLI_NO_RUN = "1";
  const { runByAgent } = await import("../packages/cli/src/agent");
  delete process.env.BREACHFLAG_CLI_NO_RUN;
  assert.equal(runByAgent({}), false);
  assert.equal(runByAgent({ CLAUDECODE: "1" }), true);
  assert.equal(runByAgent({ CURSOR_AGENT: "1" }), true);
  assert.equal(runByAgent({ AGENT: "goose" }), true);
  assert.equal(runByAgent({ AGENT: "0" }), false);
  assert.equal(runByAgent({ CURSOR_TRACE_ID: "x" }), false, "a person typing in Cursor's terminal");
  assert.equal(runByAgent({ CURSOR_TRACE_ID: "x", PAGER: "head -n 10000 | cat" }), true, "Cursor's agent");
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

test("cli: anonymous usage counts, easy to turn off", async () => {
  process.env.BREACHFLAG_CLI_NO_RUN = "1";
  const { telemetryOff, sendTelemetry } = await import("../packages/cli/src/telemetry");
  delete process.env.BREACHFLAG_CLI_NO_RUN;
  assert.equal(telemetryOff({}), false);
  assert.equal(telemetryOff({ DO_NOT_TRACK: "1" }), true);
  assert.equal(telemetryOff({ BREACHFLAG_TELEMETRY: "off" }), true);
  assert.equal(telemetryOff({}, ["--no-telemetry"]), true);
  let sent: Record<string, unknown> | undefined;
  await sendTelemetry(
    { version: "1.0.0", high: 2, med: 1, low: 0, checkIds: ["KEY-01"], builders: ["Lovable"], agent: true, ci: false },
    (async (_url: string, init: RequestInit) => {
      sent = JSON.parse(String(init.body));
      return new Response(null, { status: 204 });
    }) as typeof fetch,
  );
  assert.deepEqual(Object.keys(sent ?? {}).sort(), ["agent", "builders", "checkIds", "ci", "high", "low", "med", "version"], "nothing else is sent");
  await sendTelemetry({ version: "1.0.0", high: 0, med: 0, low: 0, checkIds: [], builders: [], agent: false, ci: false }, (async () => {
    throw new Error("offline");
  }) as typeof fetch);
  const out = spawnSync("node", [cli, "test/fixtures/leaky-app", "--no-agent", "--no-color"], { encoding: "utf8", env: { ...process.env, BREACHFLAG_TELEMETRY: "" } });
  assert.match(out.stdout, /Sends anonymous counts/, "people are told");
  const off = spawnSync("node", [cli, "test/fixtures/leaky-app", "--no-agent", "--no-telemetry"], { encoding: "utf8" });
  assert.equal(off.status, 0, "--no-telemetry is accepted");
});

test("cli: an empty folder is an error, not an all-clear", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bf-empty-"));
  const out = spawnSync("node", [cli, dir, "--no-agent"], { encoding: "utf8" });
  assert.equal(out.status, 2);
  assert.match(out.stderr, /No app code found/);
});
