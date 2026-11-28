// `npx breachflag`: scan the app in this folder on your own computer.
// Runs the same code scanner as breachflag.com, offline. Nothing is uploaded
// and no account is needed. Built into one file by packages/cli/build.mjs.
import path from "node:path";
import { stat } from "node:fs/promises";
import { scanRepository } from "../../../src/scanner";
import { CATALOG } from "../../../src/lib/catalog";
import type { Finding, Severity } from "../../../src/scanner/types";

declare const __VERSION__: string;

const HELP = `breachflag: compliance and security checks for AI-built apps

Usage
  npx breachflag [folder] [options]

Scans the app in [folder] (default: this folder) on your computer.
Nothing is uploaded and no account is needed.

Options
  --json            Print the results as JSON
  --fail-on <level> Exit with code 1 if anything this serious is found
                    (high, med or low). Handy in CI.
  --no-color        Plain text output
  -v, --version     Show the version
  -h, --help        Show this help

Full scan (code history, live site, AI review, daily checks): https://breachflag.com
`;

const ORDER: Severity[] = ["high", "med", "low"];
const FULL_SCAN_URL = "https://breachflag.com/?ref=cli";

/**
 * What this quick check couldn't do, and what the full scan adds. Lines use
 * {colour:text} markers. Up to two nudges tied to what was actually found.
 */
export function fullScanNote(checksRun: number, findings: Finding[], vendors: string[]): string[] {
  const total = CATALOG.length;
  const nudges: string[] = [];
  if (findings.some((f) => f.checkId.startsWith("KEY-")))
    nudges.push("You had a secret in your code. If it was ever committed, it's still in your Git history. The full scan reads every commit.");
  if (findings.some((f) => f.checkId.startsWith("CKS-")))
    nudges.push("The full scan visits your live site to see which trackers really load before anyone clicks Accept.");
  if (nudges.length < 2 && vendors.some((v) => /supabase/i.test(v)))
    nudges.push("The full scan can check your live Supabase rules (read-only), not just the files in your code.");
  return [
    "{dim:──────────────────────────────────────────────────────────────}",
    `{bold:This quick check ran ${checksRun} of ${total} checks,} on your code, on this computer.`,
    ...nudges.slice(0, 2).map((n) => `{yellow:→} ${n}`),
    "",
    `{bold:The full scan runs all ${total}} and adds:`,
    "  • a visit to your live site, like a real user",
    "  • your Git history, for keys you deleted but never revoked",
    "  • an AI review of your privacy policy, terms and copy",
    "  • public record and package vulnerability checks",
    "  • daily monitoring, alerts and one prompt that fixes everything",
    "",
    `Free during the beta: {bold:${FULL_SCAN_URL}}`,
    "{dim:Automated checks, not legal advice.}",
  ];
}
const LABEL: Record<Severity, string> = { high: "HIGH", med: "MEDIUM", low: "LOW" };

function parse(argv: string[]) {
  const opts = { dir: ".", json: false, color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR, failOn: undefined as Severity | undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") return { ...opts, help: true };
    if (a === "-v" || a === "--version") return { ...opts, version: true };
    if (a === "--json") opts.json = true;
    else if (a === "--no-color") opts.color = false;
    else if (a === "--fail-on") {
      const level = (argv[++i] ?? "").toLowerCase().replace("medium", "med") as Severity;
      if (!ORDER.includes(level)) throw new Error("--fail-on takes high, med or low");
      opts.failOn = level;
    } else if (a.startsWith("-")) throw new Error(`Unknown option ${a}. Try --help.`);
    else opts.dir = a;
  }
  return opts;
}

function paint(on: boolean) {
  const c = (code: string) => (s: string) => (on ? `\x1b[${code}m${s}\x1b[0m` : s);
  return { red: c("31"), yellow: c("33"), dim: c("2"), bold: c("1"), green: c("32") };
}

async function main() {
  const opts = parse(process.argv.slice(2));
  if ("help" in opts) return void process.stdout.write(HELP);
  if ("version" in opts) return void console.log(__VERSION__);

  const dir = path.resolve(opts.dir);
  const info = await stat(dir).catch(() => null);
  if (!info?.isDirectory()) throw new Error(`${opts.dir} isn't a folder.`);

  const result = await scanRepository(dir);
  const findings = result.findings.filter((f) => !f.noEvidence);
  const failed = opts.failOn ? findings.some((f) => ORDER.indexOf(f.severity) <= ORDER.indexOf(opts.failOn!)) : false;

  if (opts.json) {
    const { counts, vendors, filesScanned, checksRun } = result;
    const fullScan = { checksRun, checksTotal: CATALOG.length, url: FULL_SCAN_URL };
    console.log(JSON.stringify({ version: __VERSION__, filesScanned, checksRun, counts, vendors, findings, fullScan }, null, 2));
    process.exitCode = failed ? 1 : 0;
    return;
  }

  const p = paint(opts.color);
  const sev = (s: Severity) => (s === "high" ? p.red : s === "med" ? p.yellow : p.dim)(`[${LABEL[s]}]`);
  const out: string[] = [];
  out.push("", p.bold("BreachFlag") + p.dim(` v${__VERSION__}`) + `  scanned ${result.filesScanned} files in ${opts.dir}`);
  if (result.vendors.length) out.push(p.dim(`Services found: ${result.vendors.join(", ")}`));

  if (!findings.length) {
    out.push("", p.green("No issues found by the quick checks."));
  } else {
    const sorted = [...findings].sort((a: Finding, b: Finding) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
    for (const f of sorted) {
      const where = f.file ? p.dim(` ${f.file}${f.line ? `:${f.line}` : ""}`) : "";
      out.push("", `${sev(f.severity)} ${p.bold(f.title)}${where}`);
      if (f.evidence) out.push(p.dim(`  Found: ${f.evidence}`));
      out.push(`  Fix: ${f.fix}`);
    }
    const { high, med, low } = result.counts;
    out.push("", p.bold(`${findings.length} issue${findings.length === 1 ? "" : "s"} found: `) + `${p.red(`${high} high`)}, ${p.yellow(`${med} medium`)}, ${low} low`);
  }

  const full = fullScanNote(result.checksRun, findings, result.vendors);
  out.push("", ...full.map((l) => l.replace(/\{(\w+):([^}]*)\}/g, (_, k: keyof ReturnType<typeof paint>, t: string) => p[k](t))), "");
  console.log(out.join("\n"));
  process.exitCode = failed ? 1 : 0;
}

process.stdout.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EPIPE") process.exit(0);
  throw err;
});

main().catch((err: Error) => {
  console.error(`breachflag: ${err.message}`);
  process.exit(2);
});
