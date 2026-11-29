// Regenerates the public sample report (/sample-report) from a real scan of
// the demo app in test/fixtures/leaky-app. Run: npm run sample-report
// The keys in that fixture are fake, and evidence is redacted by the scanner.
import { writeFile } from "node:fs/promises";
import { scanRepository } from "../src/scanner";

async function main() {
  const result = await scanRepository("test/fixtures/leaky-app");
  const findings = result.findings
    .filter((f) => !f.noEvidence)
    .map(({ checkId, severity, title, detail, fix, file, line, evidence }) => ({ checkId, severity, title, detail, fix, file, line, evidence }));
  const sample = {
    app: "demo-saas",
    filesScanned: result.filesScanned,
    checksRun: result.checksRun,
    counts: result.counts,
    vendors: result.vendors,
    findings,
  };
  await writeFile("src/lib/sample-report.json", `${JSON.stringify(sample, null, 2)}\n`);
  console.log(`Sample report: ${findings.length} issues from ${result.filesScanned} files`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
