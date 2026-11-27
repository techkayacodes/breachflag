import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { redact } from "@/scanner/files";
import { decodeJwtRole, JWT, SECRET_PATTERNS } from "@/scanner/checks/secrets";
import type { Finding } from "@/scanner/types";

// KEY-02: keys that were deleted from the code but are still in Git history.
// Anyone who can see the repository (or ever cloned it) can get them back,
// so they must be revoked, not just deleted. We read the history only:
// a partial clone of recent commits, scanned for lines that added a key.

const exec = promisify(execFile);

export const HISTORY_IDS = ["KEY-02"];

export type HistoryOptions = {
  /** How many recent commits to read. */
  maxCommits?: number;
  /** Stop reading after this many bytes of diff. */
  maxBytes?: number;
  timeoutMs?: number;
};

export type HistoryResult = { findings: Finding[]; ran: string[]; commits: number };

type Hit = { name: string; sha: string; file: string; secret: string; date: string };

/** Clones the repository's recent history with a read-only token, scans it, then deletes it. */
export async function scanGitHistory(
  token: string,
  fullName: string,
  currentText: string,
  opts: HistoryOptions = {},
): Promise<HistoryResult> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(fullName)) return { findings: [], ran: [], commits: 0 };
  const dir = await mkdtemp(path.join(tmpdir(), "bf-hist-"));
  try {
    const depth = String(opts.maxCommits ?? 500);
    // The token goes in a header, never on the command line or in the remote URL.
    const header = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`;
    await exec(
      "git",
      ["-c", `http.extraHeader=${header}`, "clone", "--quiet", "--bare", "--no-tags", "--single-branch", "--depth", depth, `https://github.com/${fullName}.git`, dir],
      { timeout: opts.timeoutMs ?? 90_000, maxBuffer: 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } },
    );
    return await scanHistoryDir(dir, currentText, opts);
  } catch {
    return { findings: [], ran: [], commits: 0 };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Scans an existing Git directory (bare or not). Exported for tests. */
export async function scanHistoryDir(gitDir: string, currentText: string, opts: HistoryOptions = {}): Promise<HistoryResult> {
  const maxBytes = opts.maxBytes ?? 60 * 1024 * 1024;
  const { stdout } = await exec(
    "git",
    ["-C", gitDir, "log", "-p", "--no-color", "--no-ext-diff", "--unified=0", "--diff-filter=AM", "--format=@@@COMMIT %H %cI", `-n`, String(opts.maxCommits ?? 500)],
    { maxBuffer: maxBytes, timeout: opts.timeoutMs ?? 90_000 },
  ).catch((e: { stdout?: string }) => ({ stdout: e.stdout ?? "" }));

  const hits: Hit[] = [];
  const seen = new Set<string>();
  let sha = "";
  let date = "";
  let file = "";
  let commits = 0;
  for (const line of stdout.split("\n")) {
    if (line.startsWith("@@@COMMIT ")) {
      [, sha, date] = line.split(" ");
      commits++;
      continue;
    }
    if (line.startsWith("+++ ")) {
      file = line.replace(/^\+\+\+ (b\/)?/, "");
      continue;
    }
    if (!line.startsWith("+") || line.startsWith("+++")) continue;
    if (/\.(example|sample|template)$|(^|\/)(test|tests|__tests__|fixtures?)\//i.test(file)) continue;
    const added = line.slice(1);
    for (const p of SECRET_PATTERNS) {
      for (const m of added.matchAll(p.regex)) consider(p.name, m[0]);
    }
    for (const m of added.matchAll(JWT)) if (decodeJwtRole(m[1]) === "service_role") consider("Supabase service role key", m[0]);
  }

  function consider(name: string, secret: string) {
    if (seen.has(secret)) return;
    seen.add(secret);
    // Still in the current code: the main secrets check already reports it.
    if (currentText.includes(secret)) return;
    hits.push({ name, sha, file, secret, date });
  }

  const findings: Finding[] = hits.slice(0, 20).map((h) => ({
    checkId: "KEY-02",
    severity: /test secret/i.test(h.name) ? "med" : "high",
    title: `${h.name} still in your Git history`,
    detail: `It was removed from the code, but commit ${h.sha.slice(0, 7)}${h.date ? ` (${h.date.slice(0, 10)})` : ""} added it to ${h.file}, and that commit is still in the repository. Anyone who can see the repository, or cloned it before, can get the key back.`,
    fix: "Revoke this key with the provider and create a new one. Deleting it from the code is not enough. Rewriting Git history is optional once the key is revoked.",
    file: h.file,
    evidence: `${redact(h.secret)} (commit ${h.sha.slice(0, 7)})`,
  }));
  return { findings, ran: commits > 0 ? HISTORY_IDS : [], commits };
}
