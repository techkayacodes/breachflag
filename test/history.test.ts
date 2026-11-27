import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { scanHistoryDir } from "../src/history";

test("finds keys removed from the code but still in history", async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "bf-hist-test-"));
  const git = (...a: string[]) => execFileSync("git", ["-C", dir, "-c", "user.email=t@t", "-c", "user.name=t", ...a]);
  try {
    git("init", "-q");
    const leaked = "sk_live_" + "A1b2C3d4E5f6G7h8I9j0K1l2";
    const still = "sk_live_" + "Z9y8X7w6V5u4T3s2R1q0P9o8";
    writeFileSync(path.join(dir, "stripe.ts"), `const key = "${leaked}";\n`);
    writeFileSync(path.join(dir, ".env.example"), `STRIPE_SECRET_KEY=sk_live_${"x".repeat(24)}\n`);
    git("add", "."); git("commit", "-qm", "add stripe");
    writeFileSync(path.join(dir, "stripe.ts"), `const key = process.env.STRIPE_SECRET_KEY;\nconst other = "${still}";\n`);
    git("add", "."); git("commit", "-qm", "move key to env");
    const current = `const key = process.env.STRIPE_SECRET_KEY;\nconst other = "${still}";\n`;
    const r = await scanHistoryDir(dir, current);
    assert.equal(r.commits, 2);
    assert.deepEqual(r.ran, ["KEY-02"]);
    assert.equal(r.findings.length, 1, "only the removed key, not the one still in code or the example file");
    const f = r.findings[0];
    assert.equal(f.checkId, "KEY-02");
    assert.equal(f.file, "stripe.ts");
    assert.ok(!(f.evidence ?? "").includes(leaked), "the key is redacted");
    assert.doesNotMatch(f.detail + f.title + f.fix, /—/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
