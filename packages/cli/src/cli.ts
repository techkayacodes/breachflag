// `npx breachflag`: scan the app in this folder on your own computer.
// Runs the same code scanner as breachflag.com, offline. Nothing is uploaded
// and no account is needed. Built into one file by packages/cli/build.mjs.
import path from "node:path";
import { readFile, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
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
  --full            Open the full scan for this app in your browser
  --json            Print the results as JSON
  --fail-on <level> Exit with code 1 if anything this serious is found
                    (high, med or low). Handy in CI.
  --no-color        Plain text output
  -v, --version     Show the version
  -h, --help        Show this help

Full scan (code history, live site, AI review, daily checks): https://breachflag.com
`;

const ORDER: Severity[] = ["high", "med", "low"];
const SITE = "https://breachflag.com/";

/** The GitHub repository ("owner/name") this folder belongs to, from .git/config. */
export async function githubRepo(dir: string): Promise<string | null> {
  let d = dir;
  for (let i = 0; i < 6; i++) {
    const config = await readFile(path.join(d, ".git", "config"), "utf8").catch(() => null);
    if (config) {
      const origin = config.split(/\n(?=\[)/).find((s) => /^\[remote "origin"\]/.test(s)) ?? config;
      const m = origin.match(/url\s*=\s*\S*github\.com[:/]([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\s*$/m);
      return m ? `${m[1]}/${m[2]}` : null;
    }
    const up = path.dirname(d);
    if (up === d) break;
    d = up;
  }
  return null;
}

/**
 * The personal link to the full scan: lands on breachflag.com with this check's
 * results, and its button starts the full scan on this repository after sign-in.
 */
export function fullScanUrl(o: { repo: string | null; issues: number; high: number; ran: number; total: number }): string {
  const u = new URL(SITE);
  u.searchParams.set("ref", "cli");
  if (o.repo) u.searchParams.set("repo", o.repo);
  u.searchParams.set("issues", String(o.issues));
  u.searchParams.set("high", String(o.high));
  u.searchParams.set("ran", String(o.ran));
  u.searchParams.set("total", String(o.total));
  return u.toString().replace("%2F", "/");
}

function openInBrowser(url: string) {
  const [cmd, args] =
    process.platform === "darwin" ? ["open", [url]] : process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : ["xdg-open", [url]];
  try {
    spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => undefined).unref();
  } catch {
    // No browser here (CI, a server): the link is printed anyway.
  }
}

/**
 * What this quick check couldn't do, and what the full scan adds. Lines use
 * {colour:text} markers. Up to two nudges tied to what was actually found.
 */
export function fullScanNote(checksRun: number, findings: Finding[], vendors: string[], url: string, repo: string | null): string[] {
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
    `Your first full scan is free${repo ? ` and starts on ${repo} by itself` : ""}:`,
    `{bold:${url}}`,
    "{dim:Or run npx breachflag --full to open it.}",
    "{dim:Automated checks, not legal advice.}",
  ];
}
const LABEL: Record<Severity, string> = { high: "HIGH", med: "MEDIUM", low: "LOW" };

function parse(argv: string[]) {
  const opts = { dir: ".", json: false, full: false, color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR, failOn: undefined as Severity | undefined };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") return { ...opts, help: true };
    if (a === "-v" || a === "--version") return { ...opts, version: true };
    if (a === "--json") opts.json = true;
    else if (a === "--full") opts.full = true;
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
  const repo = await githubRepo(dir);
  const url = fullScanUrl({ repo, issues: findings.length, high: result.counts.high, ran: result.checksRun, total: CATALOG.length });
  if (opts.full) openInBrowser(url);
  const failed = opts.failOn ? findings.some((f) => ORDER.indexOf(f.severity) <= ORDER.indexOf(opts.failOn!)) : false;

  if (opts.json) {
    const { counts, vendors, filesScanned, checksRun } = result;
    const fullScan = { checksRun, checksTotal: CATALOG.length, repo, url };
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

  const full = fullScanNote(result.checksRun, findings, result.vendors, url, repo);
  out.push("", ...full.map((l) => l.replace(/\{(\w+):([^}]*)\}/g, (_, k: keyof ReturnType<typeof paint>, t: string) => p[k](t))), "");
  console.log(out.join("\n"));
  process.exitCode = failed ? 1 : 0;
}

process.stdout.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EPIPE") process.exit(0);
  throw err;
});

// Tests import this file for its helpers without running the CLI.
if (!process.env.BREACHFLAG_CLI_NO_RUN) {
  main().catch((err: Error) => {
    console.error(`breachflag: ${err.message}`);
    process.exit(2);
  });
}
