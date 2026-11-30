import assert from "node:assert/strict";
import { test } from "node:test";
import { adminLogins, buildStats, type CliLite, type ScanLite } from "../src/lib/admin-stats";

const now = new Date("2026-12-10T12:00:00Z");
const scan = (o: Partial<ScanLite>): ScanLite => ({
  user_id: "u1", target: "o/a", status: "done", created_at: "2026-12-01T10:00:00Z", started_at: "2026-12-01T10:00:00Z",
  finished_at: "2026-12-01T10:02:00Z", trigger: "manual", high: 0, med: 0, low: 0, builders: [], resolved: 0, ai_at: null, ...o,
});
const cli = (o: Partial<CliLite>): CliLite => ({ created_at: "2026-12-09T10:00:00Z", version: "0.6.0", high: 0, med: 0, low: 0, check_ids: [], builders: [], agent: false, ci: false, ...o });

test("admin stats: apps, first scans, headline percentages and the issue tally", () => {
  const s = buildStats({
    now,
    scans: [
      scan({ high: 2, med: 1, builders: ["Lovable"], ai_at: "2026-12-01T10:01:00Z" }),
      scan({ created_at: "2026-12-05T10:00:00Z", started_at: "2026-12-05T10:00:00Z", trigger: "push", high: 0, med: 1, resolved: 2, builders: ["Lovable"], ai_at: "2026-12-01T10:01:00Z" }),
      scan({ user_id: "u2", target: "o/b", low: 1, builders: ["Cursor"] }),
      scan({ user_id: "u3", target: "o/c", status: "failed" }),
    ],
    cli: [cli({ high: 1, check_ids: ["KEY-01", "PRV-01"], builders: ["Lovable"], agent: true }), cli({ ci: true, check_ids: ["KEY-01"] })],
    appChecks: [{ user_id: "u1", target: "o/a", check_ids: ["KEY-04", "DAT-01"] }, { user_id: "u2", target: "o/b", check_ids: ["PRV-01"] }],
    appChecksWeek: [{ user_id: "u1", target: "o/a", check_ids: ["KEY-04"] }],
    appChecksLastWeek: [],
  });
  const p = s.public;
  assert.equal(p.fullScans, 3);
  assert.equal(p.cliScans, 1, "CI runs aren't counted");
  assert.equal(p.appsChecked, 3, "two apps' first scans plus one CLI run");
  assert.equal(p.avgIssues, 1.7, "(3 + 1 + 1) / 3");
  assert.equal(p.pctWithHigh, 67);
  assert.equal(p.issuesFixed, 2);
  assert.equal(p.headlines[0].pct, 67, "keys: app a (KEY-04) and the CLI run (KEY-01)");
  assert.equal(p.headlines.find((h) => h.label === "No privacy policy")?.pct, 67);
  assert.deepEqual(p.issues.map((i) => i.id).slice(0, 1), ["PRV-01"]);
  assert.ok(p.issues.every((i) => !("target" in i)), "no app names in the public numbers");
  assert.deepEqual(p.builders.find((b) => b.name === "Lovable"), { name: "Lovable", apps: 2, avgIssues: 2, pctHigh: 100 });
  assert.equal(s.business.failedPct, 25);
  assert.equal(s.business.aiRun, 1);
  assert.equal(s.business.aiReused, 1, "the merge scan reused the earlier review");
  assert.equal(s.business.cliAgent, 1);
  assert.equal(s.business.cliCi, 1);
});

test("admin stats: only listed GitHub logins can see the page", () => {
  assert.deepEqual(adminLogins({ ADMIN_GITHUB_LOGINS: "ThomasLRW, other" }), ["thomaslrw", "other"]);
  assert.deepEqual(adminLogins({ FREE_GITHUB_LOGINS: "thomaslrw" }), ["thomaslrw"]);
  assert.deepEqual(adminLogins({}), [], "nobody when nothing is set");
});
