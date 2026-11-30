import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  downloadTarball,
  installationToken,
  latestCommit,
} from "@/lib/github/app";
import { CLEARABLE_BY_LIVE, LIVE_CHECK_IDS, runLiveCheck } from "@/live";
import { encodeResults, mergeProfiles, resolveResults, tally } from "@/coverage";
import { LIVE_EXTRA_IDS, LIVE_TEXT_IDS } from "@/live/ids";
import { runLookups } from "@/lookups";
import { runSecurityLookups } from "@/lookups/security";
import { AUTHORITATIVE, checkStripe, checkSupabase, type ConnectionResult } from "@/connections";
import { connectionsConfigured, decrypt } from "@/lib/crypto";
import { aiProvider, runAiReview } from "@/ai/review";
import { runEvidence } from "@/evidence";
import { CATALOG, toCatalogIds } from "@/lib/catalog";
import { verifySite } from "@/lib/site-verify";
import { scanRepository, type ScanResult } from "@/scanner";
import type { Finding } from "@/scanner/types";
import { notifyChanges } from "./notify";
import { changesSince } from "./watch";
import { CHECK_LABELS, Progress } from "./progress";
import { scanGitHistory } from "@/history";

const exec = promisify(execFile);
export const MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024;

export type ScanRow = {
  id: string;
  user_id: string;
  target_type: string;
  target: string;
  installation_id: number | null;
  summary?: { trigger?: string } | null;
};

/** Shown to the user in the dashboard when a scan fails. Never includes internals. */
export class UserFacingError extends Error {}

export async function runScan(
  db: SupabaseClient,
  scan: ScanRow,
): Promise<void> {
  if (scan.target_type !== "repo" || !scan.installation_id) {
    throw new UserFacingError("This scan has no GitHub repository attached.");
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(scan.target)) {
    throw new UserFacingError("That repository name isn't valid.");
  }

  // The installation must belong to the person who asked for the scan.
  const { data: installation } = await db
    .from("github_installations")
    .select("id, user_id, suspended_at")
    .eq("id", scan.installation_id)
    .maybeSingle();
  if (!installation || installation.user_id !== scan.user_id) {
    throw new UserFacingError(
      "Your GitHub connection was removed. Connect GitHub again and retry.",
    );
  }
  if (installation.suspended_at) {
    throw new UserFacingError(
      "BreachFlag is suspended on your GitHub account. Re-enable it on GitHub and retry.",
    );
  }

  const progress = new Progress(db, scan.id);
  progress.start("Opening your repository on GitHub", scan.target);

  // GitHub only issues this token for repositories the user chose to share,
  // so a repository outside the installation fails here.
  const token = await installationToken(scan.installation_id);
  let commit;
  try {
    commit = await latestCommit(token, scan.target);
  } catch {
    throw new UserFacingError(
      "We couldn't open that repository. Check it's still shared with BreachFlag on GitHub.",
    );
  }

  progress.done(`${scan.target}, ${commit.branch} at ${commit.sha.slice(0, 7)}`);
  progress.start("Downloading your code");
  let archive: Buffer;
  try {
    archive = await downloadTarball(
      token,
      scan.target,
      commit.sha,
      MAX_DOWNLOAD_BYTES,
    );
  } catch (err) {
    if (err instanceof Error && err.message === "REPO_TOO_LARGE") {
      throw new UserFacingError(
        "This repository is over 150 MB, which is more than we can scan right now.",
      );
    }
    throw err;
  }
  progress.done(`${(archive.length / 1024 / 1024).toFixed(1)} MB`);
  progress.start("Reading your files");
  const result = await scanTarball(archive, {
    onLoaded: (n) => progress.done(`${n.toLocaleString("en-GB")} files read`),
    onCheck: (name, found) => progress.add(CHECK_LABELS[name] ?? `Running ${name} checks`, found ? `${found} found` : "Nothing found", found),
  });
  progress.add("Checking your packages against the public vulnerability database");
  let findings: (Finding & { source: string })[] = result.findings.map((f) => ({ ...f, source: "code" }));

  // Keys removed from the code but still in Git history.
  progress.start("Reading your Git history for keys that were deleted but not revoked");
  const history = await scanGitHistory(token, scan.target, [result.corpus.code, result.corpus.docs, result.corpus.site].join("\n"));
  progress.done(history.commits ? `${history.commits} commit${history.commits === 1 ? "" : "s"} read` : "Couldn't read the history this time", history.findings.length);
  findings.push(...history.findings.map((f) => ({ ...f, source: "code" })));

  // Live site: only if the user verified they control it, and it still checks out.
  const live = await liveCheck(db, scan, (label) => progress.start(label));
  if (live.result) progress.add("Live site checked", `${live.result.pages.length} page${live.result.pages.length === 1 ? "" : "s"} visited`, live.result.findings.length);
  else progress.skip("Live site", live.note ?? "No live site added. Add one for the checks only a visit can do.");
  if (live.result) {
    const passed = new Set(live.result.passed);
    const codeIds = new Set(findings.map((f) => f.checkId));
    findings = [
      ...findings.filter((f) => !(CLEARABLE_BY_LIVE.includes(f.checkId) && passed.has(f.checkId))),
      // Text checks re-run on live pages only add what the code didn't already find.
      ...live.result.findings
        .filter((f) => !(f.fromLiveText && codeIds.has(f.checkId)))
        .map((f) => ({ ...f, fromLiveText: undefined, source: "live" })),
    ];
  }
  const profile = live.result?.profile ? mergeProfiles(result.profile, live.result.profile) : result.profile;
  // Public records and app store listings.
  const ids = result.identifiers;
  if (live.url) ids.domains = [...new Set([new URL(live.url).hostname.replace(/^www\./, ""), ...ids.domains])];
  if (live.result?.text) {
    for (const m of live.result.text.matchAll(/\b(Z[A-Z]\d{6}|Z\d{7})\b/g)) if (!ids.icoRefs.includes(m[1])) ids.icoRefs.push(m[1]);
  }
  progress.start("Checking public records: domains, the ICO register and app store listings");
  const lookups = await runLookups(ids, profile).catch(() => ({ findings: [] as Finding[], ran: [] as string[] }));
  const secLookups = await runSecurityLookups({ domains: ids.domains, packages: result.packages }).catch(() => ({ findings: [], ran: [] as string[] }));
  const repoFacts = repoFindings(commit, profile);
  lookups.findings.push(...secLookups.findings, ...repoFacts.findings);
  lookups.ran.push(...secLookups.ran, ...repoFacts.ran);
  progress.done(`${lookups.ran.length} lookups`, lookups.findings.length);
  const codeIds = new Set(findings.map((f) => f.checkId));
  findings.push(...lookups.findings.filter((f) => !codeIds.has(f.checkId)).map((f) => ({ ...f, source: "lookup" })));

  // Optional read-only connections (Supabase, Stripe): the live settings win over guesses from code.
  const conn = await checkConnections(db, scan, progress);
  if (conn.ran.length) {
    const passedNow = new Set(conn.passed);
    findings = findings.filter((f) => !(AUTHORITATIVE.includes(f.checkId) && passedNow.has(f.checkId) && f.source !== "connection"));
    const have = new Set(findings.map((f) => `${f.checkId}|${f.source}`));
    findings.push(...conn.findings.filter((f) => !have.has(`${f.checkId}|connection`)).map((f) => ({ ...f, source: "connection" })));
  }

  // AI review: at most once a day for automatic re-scans, to keep costs flat.
  if (aiProvider()) progress.start("AI review: reading your policies, copy and code for the checks that need judgement");
  const ai = await aiReview(db, scan, result.aiPack, profile, live.result?.text);
  if (aiProvider()) progress.done(`${ai.ran.length} checks judged`, ai.findings.length);
  const seen = new Set(findings.map((f) => f.checkId));
  findings.push(...ai.findings.filter((f) => !seen.has(f.checkId)).map((f) => ({ ...f, source: "ai" })));

  const ranSoFar = new Set([...result.ran, ...history.ran, ...(live.result?.ran ?? []), ...lookups.ran, ...conn.ran, ...ai.ran]);
  // Evidence checks for everything still open. Live-only checks stay "needs your live site".
  const liveOnlyIds = new Set(toCatalogIds([...LIVE_CHECK_IDS, ...LIVE_EXTRA_IDS, ...LIVE_TEXT_IDS, ...(ids.domains.length ? [] : ["SEC-31", "HST-07", "HST-08", "ABU-07"])]).filter((id) => !result.ran.includes(id)));
  const found = new Set(findings.map((f) => f.checkId));
  const open = CATALOG.map((b) => b.id).filter((id) => !ranSoFar.has(id) && !found.has(id) && !(liveOnlyIds.has(id) && !live.result));
  progress.start("Looking for evidence of how you run things (backups, breach plan, supplier agreements)");
  const evidence = runEvidence(result.corpus, profile, open, live.result?.text);
  progress.done(`${evidence.ran.length} checked`, evidence.findings.length);
  findings.push(...evidence.findings.map((f) => ({ ...f, noEvidence: undefined, source: "evidence" })));

  const ran = new Set([...ranSoFar, ...evidence.ran]);
  const results = resolveResults({
    profile,
    ran,
    liveOnly: liveOnlyIds,
    liveRan: Boolean(live.result),
    findings,
  });
  // Drop findings for checks that don't apply (results already keep real issues).
  findings = findings.filter((f) => results[f.checkId] !== "na");

  const counts = { high: 0, med: 0, low: 0 };
  for (const f of findings) if (f.source !== "evidence") counts[f.severity]++;
  const trigger = scan.summary?.trigger ?? "manual";
  const changes = await changesSince(db, scan, findings).catch(() => ({ new: [], resolved: [], worse: [], previousScanId: null }));
  const fresh = { count: changes.new.length, titles: changes.new.map((c) => c.title), previousScanId: changes.previousScanId };

  progress.add("Writing your report", `${findings.length} issue${findings.length === 1 ? "" : "s"} across ${ran.size} checks`);
  await progress.settle();

  if (findings.length > 0) {
    const rows = findings.map((f) => ({
      scan_id: scan.id,
      check_id: f.checkId,
      severity: f.severity,
      title: f.title,
      detail: f.detail,
      fix: f.fix,
      evidence: {
        file: f.file ?? null,
        line: f.line ?? null,
        excerpt: f.evidence ?? null,
      },
      source: f.source,
    }));
    const { error } = await db.from("findings").insert(rows);
    if (error) throw new Error(`Saving findings failed: ${error.message}`);
  }

  const { error: updateError } = await db
    .from("scans")
    .update({
      status: "done",
      finished_at: new Date().toISOString(),
      commit_sha: commit.sha,
      site_url: live.result ? live.url : null,
      summary: {
        counts,
      checksRun: ran.size,
      results: encodeResults(results),
      tally: tally(results),
      profile,
      builders: result.builders,
      ai: ai.at ? { at: ai.at, ran: ai.ran, model: ai.model, input: ai.input } : null,
      trigger,
      newIssues: fresh.count,
      changes: changes.previousScanId ? { new: changes.new.slice(0, 50), resolved: changes.resolved.slice(0, 50), worse: changes.worse.slice(0, 50) } : null,
      previousScanId: fresh.previousScanId,
      mobile: result.mobile,
      live: live.result
        ? { url: live.url, pages: live.result.pages }
        : live.note
          ? { url: live.url, note: live.note }
          : null,
        vendors: result.vendors,
        filesScanned: result.filesScanned,
        branch: commit.branch,
      },
    })
    .eq("id", scan.id);
  if (updateError)
    throw new Error(`Saving scan failed: ${updateError.message}`);
  if ((trigger === "push" || trigger === "daily") && changes.new.length + changes.worse.length > 0) {
    await notifyChanges(db, scan, changes).catch(() => 0);
  }
}

/** Unpacks a GitHub tarball into a temporary folder, runs fn on it, then deletes it. */
export async function withExtractedRepo<T>(archive: Buffer, fn: (repoDir: string) => Promise<T>): Promise<T> {
  const workDir = await mkdtemp(path.join(tmpdir(), "bf-scan-"));
  try {
    const archivePath = path.join(workDir, "repo.tar.gz");
    const srcDir = path.join(workDir, "src");
    await writeFile(archivePath, archive);
    await mkdir(srcDir);
    // --no-same-owner and --no-same-permissions keep extracted files harmless.
    await exec("tar", ["-xzf", archivePath, "-C", srcDir, "--no-same-owner", "--no-same-permissions"]);
    await rm(archivePath);

    // GitHub wraps the code in one top-level folder named after the commit.
    const entries = await readdir(srcDir, { withFileTypes: true });
    const repoDir =
      entries.length === 1 && entries[0].isDirectory() ? path.join(srcDir, entries[0].name) : srcDir;
    return await fn(repoDir);
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

/** Unpacks a GitHub tarball into a temporary folder, scans it, then deletes it. */
export async function scanTarball(
  archive: Buffer,
  hooks: { onLoaded?: (n: number) => void; onCheck?: (name: string, found: number) => void } = {},
): Promise<ScanResult> {
  return withExtractedRepo(archive, (dir) => scanRepository(dir, { network: true, ...hooks }));
}

async function liveCheck(
  db: SupabaseClient,
  scan: ScanRow,
  onStep?: (label: string) => void,
): Promise<{ result?: Awaited<ReturnType<typeof runLiveCheck>>; url?: string; note?: string }> {
  const { data: site } = await db
    .from("sites")
    .select("url, token, verified_at")
    .eq("user_id", scan.user_id)
    .eq("repo", scan.target)
    .maybeSingle();
  if (!site?.verified_at) return {};
  const url = site.url as string;
  if (!(await verifySite(url, site.token as string))) {
    return {
      url,
      note: "We couldn't find your verification file on the live site any more, so we skipped the live checks. Put it back and scan again.",
    };
  }
  try {
    return { url, result: await runLiveCheck(url, { executablePath: process.env.CHROMIUM_PATH || undefined, onStep }) };
  } catch {
    return { url, note: "The live site check didn't finish this time. Your code checks are below; try scanning again." };
  }
}

type AiOutcome = { findings: Finding[]; ran: string[]; at?: string; model?: string; input?: string };

/** A fingerprint of everything the AI review reads, to tell when it's worth running again. */
export function aiInputHash(pack: string, liveText?: string): string {
  return createHash("sha256").update(pack).update("\u0000").update(liveText ?? "").digest("hex").slice(0, 32);
}

/**
 * Whether to reuse the last AI review instead of paying for a new one:
 * - nothing the AI reads has changed (any scan, up to a week, so rule updates still get picked up), or
 * - an automatic scan (a merge or the daily check) within a day of the last review.
 * "Scan again" with changed code always gets a fresh review.
 */
export function reuseAiReview(o: { trigger: string; sameInput: boolean; ageMs: number }): boolean {
  if (o.sameInput && o.ageMs < 7 * 24 * 3600_000) return true;
  return o.trigger !== "manual" && o.ageMs < 24 * 3600_000;
}

async function aiReview(
  db: SupabaseClient,
  scan: ScanRow,
  pack: string,
  profile: Parameters<typeof runAiReview>[1],
  liveText?: string,
): Promise<AiOutcome> {
  if (!aiProvider()) return { findings: [], ran: [] };
  const input = aiInputHash(pack, liveText);
  const { data: prev } = await db
    .from("scans")
    .select("id, summary")
    .eq("user_id", scan.user_id)
    .eq("target", scan.target)
    .eq("status", "done")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const prevAi = (prev?.summary as { ai?: { at: string; ran: string[]; model?: string; input?: string } } | null)?.ai;
  if (prev && prevAi) {
    const ageMs = Date.now() - new Date(prevAi.at).getTime();
    if (reuseAiReview({ trigger: scan.summary?.trigger ?? "manual", sameInput: prevAi.input === input, ageMs })) {
      const { data: rows } = await db
        .from("findings")
        .select("check_id, severity, title, detail, fix, evidence")
        .eq("scan_id", prev.id)
        .eq("source", "ai");
      const findings = (rows ?? []).map((r) => ({
        checkId: r.check_id as string,
        severity: r.severity as Finding["severity"],
        title: r.title as string,
        detail: (r.detail as string) ?? "",
        fix: (r.fix as string) ?? "",
        file: (r.evidence as { file?: string } | null)?.file ?? undefined,
        evidence: (r.evidence as { excerpt?: string } | null)?.excerpt ?? undefined,
      }));
      // Keep the original input fingerprint, so the next comparison is with what the AI actually read.
      return { findings, ran: prevAi.ran, at: prevAi.at, model: prevAi.model, input: prevAi.input };
    }
  }
  const r = await runAiReview(pack, profile, { liveText }).catch(() => ({ findings: [], ran: [] as string[] }));
  return {
    findings: r.findings,
    ran: r.ran,
    at: r.ran.length ? new Date().toISOString() : undefined,
    model: "model" in r ? r.model : undefined,
    input,
  };
}

/** KEY-15 and SUP-08, from what GitHub says about the repository. */
export function repoFindings(
  commit: { private?: boolean; protected?: boolean | null; branch: string },
  profile: { accounts: boolean; payments: boolean },
): { findings: Finding[]; ran: string[] } {
  const findings: Finding[] = [];
  const ran: string[] = [];
  if (commit.private !== undefined) {
    ran.push("KEY-15");
    if (!commit.private && (profile.accounts || profile.payments)) {
      findings.push({ checkId: "KEY-15", severity: "med", title: "Your app's repository is public", detail: "Anyone can read your code, including how sign-in, payments and database rules work, and any key that was ever committed. That's fine for open source, but most products mean to be private.", fix: "If it isn't meant to be open source, make the repository private in GitHub settings and revoke any key that was ever committed." });
    }
  }
  if (commit.protected !== null && commit.protected !== undefined) {
    ran.push("SUP-08");
    if (!commit.protected) {
      findings.push({ checkId: "SUP-08", severity: "low", title: `"${commit.branch}" has no branch protection`, detail: "Anyone with write access, or one stolen GitHub login, can push straight to the branch your app deploys from, or rewrite its history.", fix: "Add a branch rule in GitHub (Settings, Branches): block force pushes and deletion, and require pull requests if more than one person works on it." });
    }
  }
  return { findings, ran };
}

async function checkConnections(
  db: SupabaseClient,
  scan: ScanRow,
  progress: Progress,
): Promise<ConnectionResult> {
  const out: ConnectionResult = { findings: [], ran: [], passed: [] };
  if (!connectionsConfigured()) return out;
  const { data: rows } = await db
    .from("provider_connections")
    .select("id, provider, secret_enc, meta")
    .eq("user_id", scan.user_id)
    .eq("repo", scan.target);
  for (const row of rows ?? []) {
    const name = row.provider === "supabase" ? "Supabase" : "Stripe";
    progress.start(`Reading your ${name} settings (read-only)`);
    let r: ConnectionResult;
    try {
      const secret = decrypt(row.secret_enc as string);
      r = row.provider === "supabase" ? await checkSupabase(String((row.meta as { ref?: string }).ref ?? ""), secret) : await checkStripe(secret);
    } catch {
      r = { findings: [], ran: [], passed: [], error: "Couldn't read this connection. Connect it again." };
    }
    await db.from("provider_connections").update({ last_checked_at: new Date().toISOString(), last_error: r.error ?? null }).eq("id", row.id);
    progress.done(r.error ?? `${r.ran.length} settings checked`, r.findings.length);
    out.findings.push(...r.findings);
    out.ran.push(...r.ran);
    out.passed.push(...r.passed);
  }
  return out;
}
