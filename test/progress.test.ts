import { test } from "node:test";
import assert from "node:assert/strict";
import { Progress } from "../worker/progress";
import { scanRepository } from "../src/scanner";
import path from "node:path";

test("progress records steps in order and writes them", async () => {
  const writes: unknown[] = [];
  const db = { from: () => ({ update: (v: unknown) => ({ eq: async () => { writes.push(v); return {}; } }) }) };
  const p = new Progress(db as never, "scan-1", 0);
  p.start("Opening");
  p.done("main at abc1234");
  p.start("Reading files");
  const names: string[] = [];
  await scanRepository(path.join(import.meta.dirname, "fixtures", "leaky-app"), {
    onLoaded: (n) => p.done(`${n} files read`),
    onCheck: (name, found) => {
      names.push(name);
      p.add(name, found ? `${found} found` : "Nothing found", found);
    },
  });
  p.skip("Live site", "No live site added");
  await p.settle();
  const steps = p.all;
  assert.equal(steps[0].label, "Opening");
  assert.match(steps[1].detail ?? "", /files read/);
  assert.ok(names.length >= 15, "every check group reports");
  assert.ok(steps.some((s) => (s.found ?? 0) > 0));
  assert.equal(steps.at(-1)?.status, "skipped");
  assert.ok(steps.every((s) => s.status !== "running"));
  assert.ok(writes.length >= 1);
});
