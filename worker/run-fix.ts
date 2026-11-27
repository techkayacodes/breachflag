import type { SupabaseClient } from "@supabase/supabase-js";
import { planFixes } from "@/fixer";
import {
  canOpenPullRequests,
  downloadTarball,
  getInstallation,
  installationToken,
  latestCommit,
  openPullRequest,
} from "@/lib/github/app";
import { areaOf } from "@/lib/areas";
import { loadRepository } from "@/scanner/files";
import { MAX_DOWNLOAD_BYTES, UserFacingError, withExtractedRepo } from "./run-scan";

export type FixJobRow = {
  id: string;
  user_id: string;
  scan_id: string;
  repo: string;
  installation_id: number | null;
};

const SEVERITY = { high: "High", med: "Medium", low: "Low" } as const;

export async function runFix(db: SupabaseClient, job: FixJobRow): Promise<void> {
  if (!job.installation_id || !/^[\w.-]+\/[\w.-]+$/.test(job.repo)) {
    throw new UserFacingError("This app has no GitHub connection.");
  }
  const { data: owned } = await db
    .from("github_installations")
    .select("user_id")
    .eq("id", job.installation_id)
    .maybeSingle();
  if (!owned || owned.user_id !== job.user_id) {
    throw new UserFacingError("Your GitHub connection was removed. Connect GitHub again and retry.");
  }
  const installation = await getInstallation(job.installation_id);
  if (!canOpenPullRequests(installation)) {
    throw new UserFacingError(
      "BreachFlag needs permission to open pull requests. Approve the updated permissions on GitHub, then try again.",
    );
  }

  const token = await installationToken(job.installation_id);
  const commit = await latestCommit(token, job.repo);
  const archive = await downloadTarball(token, job.repo, commit.sha, MAX_DOWNLOAD_BYTES);

  const [{ data: authUser }, { data: site }, { data: findings }] = await Promise.all([
    db.auth.admin.getUserById(job.user_id),
    db.from("sites").select("token, verified_at").eq("user_id", job.user_id).eq("repo", job.repo).maybeSingle(),
    db
      .from("findings")
      .select("check_id, severity, title, fix, resolved_at")
      .eq("scan_id", job.scan_id)
      .is("resolved_at", null),
  ]);

  const plan = await withExtractedRepo(archive, async (dir) =>
    planFixes(await loadRepository(dir), {
      contactEmail: authUser?.user?.email ?? undefined,
      verifyToken: site && !site.verified_at ? (site.token as string) : undefined,
    }),
  );

  if (plan.changes.length === 0) {
    await db
      .from("fix_jobs")
      .update({ status: "nothing", finished_at: new Date().toISOString(), summary: { fixed: [] } })
      .eq("id", job.id);
    return;
  }

  const fixedIds = new Set(plan.fixes.flatMap((f) => f.ids));
  const todo = (findings ?? []).filter((f) => !fixedIds.has(f.check_id as string));
  const body = [
    "BreachFlag found issues in your app and fixed the ones it safely can. **Please review each change before merging.**",
    "",
    "### Fixed in this pull request",
    ...plan.fixes.map((f) => `- ${f.summary}`),
    "",
    ...(todo.length
      ? [
          "### Still to do",
          "These need a decision from you. Each one is explained in your BreachFlag report.",
          "",
          ...todo
            .slice(0, 40)
            .map((f) => `- [ ] **${SEVERITY[f.severity as keyof typeof SEVERITY]}** (${areaOf(f.check_id as string)}): ${f.title}`),
          ...(todo.length > 40 ? [`- …and ${todo.length - 40} more in your report`] : []),
          "",
        ]
      : []),
    "---",
    "Opened by [BreachFlag](https://breachflag.com). BreachFlag runs automated checks. It is not legal advice.",
  ].join("\n");

  const url = await openPullRequest(token, job.repo, {
    baseSha: commit.sha,
    baseBranch: commit.branch,
    branch: `breachflag/fixes-${job.id.slice(0, 8)}`,
    title: `BreachFlag: fix ${plan.fixes.length} compliance and security issue${plan.fixes.length === 1 ? "" : "s"}`,
    message: `Fix compliance and security issues found by BreachFlag\n\n${plan.fixes.map((f) => `- ${f.summary}`).join("\n")}`,
    body,
    changes: plan.changes,
  });

  await db
    .from("fix_jobs")
    .update({
      status: "done",
      pr_url: url,
      finished_at: new Date().toISOString(),
      summary: { fixed: [...fixedIds], fixes: plan.fixes.map((f) => f.summary), files: plan.changes.length },
    })
    .eq("id", job.id);
}

