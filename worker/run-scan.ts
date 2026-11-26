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
import { scanRepository, type ScanResult } from "@/scanner";

const exec = promisify(execFile);
const MAX_DOWNLOAD_BYTES = 150 * 1024 * 1024;

export type ScanRow = {
  id: string;
  user_id: string;
  target_type: string;
  target: string;
  installation_id: number | null;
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
  const result = await scanTarball(archive);

  if (result.findings.length > 0) {
    const rows = result.findings.map((f) => ({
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
      summary: {
        counts: result.counts,
      checksRun: result.checksRun,
        vendors: result.vendors,
        filesScanned: result.filesScanned,
        branch: commit.branch,
      },
    })
    .eq("id", scan.id);
  if (updateError)
    throw new Error(`Saving scan failed: ${updateError.message}`);
}

/** Unpacks a GitHub tarball into a temporary folder, scans it, then deletes it. */
export async function scanTarball(archive: Buffer): Promise<ScanResult> {
  const workDir = await mkdtemp(path.join(tmpdir(), "bf-scan-"));
  try {
    const archivePath = path.join(workDir, "repo.tar.gz");
    const srcDir = path.join(workDir, "src");
    await writeFile(archivePath, archive);
    await mkdir(srcDir);
    // --no-same-owner and --no-same-permissions keep extracted files harmless.
    await exec("tar", [
      "-xzf",
      archivePath,
      "-C",
      srcDir,
      "--no-same-owner",
      "--no-same-permissions",
    ]);
    await rm(archivePath);

    // GitHub wraps the code in one top-level folder named after the commit.
    const entries = await readdir(srcDir, { withFileTypes: true });
    const repoDir =
      entries.length === 1 && entries[0].isDirectory()
        ? path.join(srcDir, entries[0].name)
        : srcDir;

    return await scanRepository(repoDir, { network: true });
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
