import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFixPrompt, type PromptFinding } from "../src/lib/fix-prompt";

const f = (o: Partial<PromptFinding>): PromptFinding => ({
  check_id: "X-01", severity: "low", title: "t", detail: null, fix: null, evidence: null, source: "code", ...o,
});

test("fix prompt orders by severity and splits owner to-dos", () => {
  const p = buildFixPrompt({
    repo: "me/app",
    branch: "main",
    siteUrl: "https://app.example.com",
    findings: [
      f({ check_id: "ACC-10", severity: "low", title: "No page language", evidence: { file: "index.html", line: 2, excerpt: "<html>" } }),
      f({ check_id: "SEC-02", severity: "high", title: ".env committed", fix: "Remove it.", evidence: { file: ".env", line: 1, excerpt: "KEY=sk_…[redacted]" } }),
      f({ check_id: "PRV-13", severity: "high", title: "No vendor agreements", source: "questions" }),
      f({ check_id: "CKS-01", severity: "med", title: "Trackers before consent", source: "live" }),
    ],
  });
  assert.match(p, /me\/app, branch main/);
  assert.match(p, /https:\/\/app\.example\.com/);
  assert.ok(p.indexOf("[SEC-02]") < p.indexOf("[CKS-01]") && p.indexOf("[CKS-01]") < p.indexOf("[ACC-10]"));
  assert.ok(p.indexOf("[PRV-13]") > p.indexOf("[ACC-10]"), "owner items come last");
  assert.match(p, /Where: \.env, line 1/);
  assert.match(p, /Where: found on the live site/);
  assert.match(p, /\[redacted\]/);
  assert.match(p, /4\. \[PRV-13\]/);
  assert.doesNotMatch(p, /—/, "no em dashes");
});

test("fix prompt with nothing open", () => {
  assert.match(buildFixPrompt({ repo: "me/app", findings: [] }), /No open issues/);
});
