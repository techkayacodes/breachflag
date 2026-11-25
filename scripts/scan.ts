// Usage: npm run scan -- path/to/repo [--json]
import { scanRepository } from "../src/scanner";

process.stdout.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EPIPE") process.exit(0);
  throw err;
});

async function main() {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--")) ?? ".";
  const result = await scanRepository(dir);
  if (args.includes("--json")) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  console.log(`Scanned ${result.filesScanned} files in ${dir}`);
  console.log(`Issues found: ${result.counts.high} high, ${result.counts.med} medium, ${result.counts.low} low`);
  if (result.vendors.length) console.log(`Services detected: ${result.vendors.join(", ")}`);
  for (const f of result.findings) {
    const where = f.file ? ` (${f.file}${f.line ? `:${f.line}` : ""})` : "";
    console.log(`\n[${f.severity.toUpperCase()}] ${f.checkId} ${f.title}${where}`);
    if (f.evidence) console.log(`  Evidence: ${f.evidence}`);
    console.log(`  Fix: ${f.fix}`);
  }
  console.log("\nAutomated checks, not legal advice.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
