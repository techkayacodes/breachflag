// `npx breachflag`: scan the app in this folder on your own computer.
// Runs the same code scanner as breachflag.com, offline. Nothing is uploaded
// and no account is needed. Built into one file by packages/cli/build.mjs.
import path from "node:path";
import { readFile, stat } from "node:fs/promises";
import { spawn } from "node:child_process";
import { scanRepository } from "../../../src/scanner";
import { CATALOG } from "../../../src/lib/catalog";
import type { Finding, Severity } from "../../../src/scanner/types";
import { agentReport, runByAgent } from "./agent";
import { sendTelemetry, telemetryOff } from "./telemetry";

declare const __VERSION__: string;

const HELP = `breachflag: compliance and security checks for AI-built apps

Usage
  npx breachflag [folder] [options]

Scans the app in [folder] (default: this folder) on your computer.
Nothing is uploaded and no account is needed.

Options
  --full            Open the full scan for this app in your browser
  --json            Print the results as JSON
  --agent           Print a markdown table for an AI assistant to pass on.
                    On by default when Claude Code, Cursor, Codex or a
                    similar tool runs the command
  --no-agent        Always print the normal terminal output
  --no-telemetry    Don't send anonymous usage counts (also DO_NOT_TRACK=1)
  --fail-on <level> Exit with code 1 if anything this serious is found
                    (high, med or low). Handy in CI.
  --no-color        Plain text output
  -v, --version     Show the version
  -h, --help        Show this help

Full scan (code history, live site, AI review, daily checks): https://breachflag.com

Anonymous usage counts: after each scan the CLI sends its version, how many
issues it found, which checks found them (like KEY-01) and which AI builder
the app seems to use. Never code, file names, repository names or anything
about you. Turn off with --no-telemetry, DO_NOT_TRACK=1 or BREACHFLAG_TELEMETRY=0.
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

/** The one tip most worth showing, tied to what was actually found. */
function tip(findings: Finding[], vendors: string[]): string | null {
  if (findings.some((f) => f.checkId.startsWith("KEY-")))
    return "You had a secret in your code. If it was ever committed, it's still in your Git history.";
  if (findings.some((f) => f.checkId.startsWith("CKS-")))
    return "Only a visit to your live site shows what really loads before anyone clicks Accept.";
  if (vendors.some((v) => /supabase/i.test(v))) return "Your live Supabase rules can differ from the files in your code.";
  return null;
}

/**
 * The block that opens every report: what's still unchecked and the personal
 * link to check it. Lines use {colour:text} markers.
 */
export function fullScanIntro(o: { checksRun: number; issues: number; high: number; findings: Finding[]; vendors: string[]; url: string; repo: string | null }): string[] {
  const total = CATALOG.length;
  const left = total - o.checksRun;
  const found = o.issues
    ? `{bold:${o.issues} issue${o.issues === 1 ? "" : "s"} found}${o.high ? ` {red:(${o.high} high)}` : ""}`
    : "{green:No issues in the quick checks}";
  const t = tip(o.findings, o.vendors);
  return [
    `  ${found}`,
    `  {bold:${left} of ${total} checks not run yet}`,
    "",
    "  This quick check only reads your code. Still unchecked:",
    "    • your live site, as a real visitor sees it",
    "    • your Git history, where deleted keys still live",
    "    • an AI review of your privacy policy, terms and copy",
    "    • public records and known-vulnerable packages",
    ...(t ? ["", `  {yellow:→} ${t}`] : []),
    "",
    `  {bold:Run the other ${left} checks (your first full scan is free):}`,
    `  {bold:${o.url}}`,
    `  {dim:${o.repo ? `Sign in with GitHub and it starts on ${o.repo} by itself.` : "Sign in with GitHub and pick your app."} Or run npx breachflag --full.}`,
  ];
}

/** The short reminder that closes every report. */
export function fullScanOutro(o: { checksRun: number; issues: number; url: string }): string[] {
  const left = CATALOG.length - o.checksRun;
  return [
    "{dim:──────────────────────────────────────────────────────────────}",
    `${o.issues ? `${o.issues} issue${o.issues === 1 ? "" : "s"} found. ` : ""}{bold:${left} checks still to run}, first full scan free: {bold:${o.url}}`,
    "{dim:Automated checks, not legal advice.}",
  ];
}

const LABEL: Record<Severity, string> = { high: "HIGH", med: "MEDIUM", low: "LOW" };

function parse(argv: string[]) {
  const opts = {
    dir: ".",
    json: false,
    full: false,
    agent: runByAgent(),
    telemetry: !telemetryOff(),
    color: Boolean(process.stdout.isTTY) && !process.env.NO_COLOR,
    failOn: undefined as Severity | undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "-h" || a === "--help") return { ...opts, help: true };
    if (a === "-v" || a === "--version") return { ...opts, version: true };
    if (a === "--json") opts.json = true;
    else if (a === "--full") opts.full = true;
    else if (a === "--agent") opts.agent = true;
    else if (a === "--no-agent") opts.agent = false;
    else if (a === "--no-telemetry") opts.telemetry = false;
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
  // Nothing to read usually means the wrong folder, not a clean app.
  if (!result.filesScanned) {
    throw new Error(`No app code found in ${opts.dir === "." ? "this folder" : opts.dir}. Run it in your app's folder, the one with package.json.`);
  }
  const findings = result.findings.filter((f) => !f.noEvidence);
  const repo = await githubRepo(dir);
  const url = fullScanUrl({ repo, issues: findings.length, high: result.counts.high, ran: result.checksRun, total: CATALOG.length });
  if (opts.full) openInBrowser(url);
  const failed = opts.failOn ? findings.some((f) => ORDER.indexOf(f.severity) <= ORDER.indexOf(opts.failOn!)) : false;
  // Sent in the background while the report prints; waited for (briefly) at the end.
  const counted = opts.telemetry
    ? sendTelemetry({
        version: __VERSION__,
        ...result.counts,
        checkIds: [...new Set(findings.map((f) => f.checkId))],
        builders: result.builders,
        agent: opts.agent,
        ci: Boolean(process.env.CI),
      })
    : Promise.resolve();

  if (opts.json) {
    const { counts, vendors, filesScanned, checksRun } = result;
    const fullScan = { checksRun, checksTotal: CATALOG.length, repo, url };
    console.log(JSON.stringify({ version: __VERSION__, filesScanned, checksRun, counts, vendors, findings, fullScan }, null, 2));
    process.exitCode = failed ? 1 : 0;
    await counted;
    return;
  }

  if (opts.agent) {
    console.log(
      agentReport({
        version: __VERSION__,
        where: repo ?? opts.dir,
        filesScanned: result.filesScanned,
        findings,
        counts: result.counts,
        left: CATALOG.length - result.checksRun,
        url,
      }),
    );
    process.exitCode = failed ? 1 : 0;
    await counted;
    return;
  }

  const p = paint(opts.color);
  const fmt = (l: string) => l.replace(/\{(\w+):([^}]*)\}/g, (_, k: keyof ReturnType<typeof paint>, t: string) => p[k](t));
  const sev = (s: Severity) => (s === "high" ? p.red : s === "med" ? p.yellow : p.dim)(`[${LABEL[s]}]`);
  const { high, med, low } = result.counts;
  const out: string[] = [];
  out.push("", p.bold("BreachFlag quick check") + p.dim(` v${__VERSION__}`) + `  ${repo ?? opts.dir} · ${result.filesScanned} files`, "");
  out.push(...fullScanIntro({ checksRun: result.checksRun, issues: findings.length, high, findings, vendors: result.vendors, url, repo }).map(fmt));

  if (findings.length) {
    out.push("", p.dim("──────────────────────────────────────────────────────────────"));
    out.push(p.bold(`What the quick check found: `) + `${p.red(`${high} high`)}, ${p.yellow(`${med} medium`)}, ${low} low`);
    if (result.vendors.length) out.push(p.dim(`Services found: ${result.vendors.join(", ")}`));
    const sorted = [...findings].sort((a: Finding, b: Finding) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
    for (const f of sorted) {
      const where = f.file ? p.dim(` ${f.file}${f.line ? `:${f.line}` : ""}`) : "";
      out.push("", `${sev(f.severity)} ${p.bold(f.title)}${where}`);
      if (f.evidence) out.push(p.dim(`  Found: ${f.evidence}`));
      out.push(`  Fix: ${f.fix}`);
    }
  }

  out.push("", ...fullScanOutro({ checksRun: result.checksRun, issues: findings.length, url }).map(fmt));
  out.push("", p.dim("Found this useful? Star BreachFlag on GitHub: https://github.com/thomaslrw/breachflag"));
  if (opts.telemetry) out.push(p.dim("Sends anonymous counts (no code or names) to improve BreachFlag. Turn off: --no-telemetry"));
  out.push("");
  console.log(out.join("\n"));
  process.exitCode = failed ? 1 : 0;
  await counted;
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
