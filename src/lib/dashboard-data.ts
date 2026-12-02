import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listInstallationRepos, type Repo } from "@/lib/github/app";

// Shared loaders for the dashboard. Every query goes through the signed-in
// user's client, so row level security limits results to their own data.

export type Severity = "high" | "med" | "low";

export type AppRef = { repo: Repo; installationId: number };

export type ScanSummary = {
  counts?: Record<Severity, number>;
  newIssues?: number;
  trigger?: string;
  branch?: string;
  live?: { url?: string } | null;
  changes?: { new: unknown[]; resolved: unknown[]; worse: unknown[] } | null;
  /** Every check's result, encoded (see decodeResults). */
  results?: Record<string, string>;
};

export type ScanRow = {
  id: string;
  target: string;
  status: "queued" | "running" | "done" | "failed";
  created_at: string;
  finished_at: string | null;
  installation_id: number | null;
  summary: ScanSummary | null;
};

export type Issue = {
  id: string;
  check_id: string;
  severity: Severity;
  title: string;
  detail: string | null;
  fix: string | null;
  resolved_at: string | null;
  source: string | null;
  evidence: { file: string | null; line: number | null; excerpt: string | null } | null;
  /** Set when the user marked it "Not relevant" for this app. */
  dismissed?: { reason: string | null } | null;
};

/** Every repository the user shared with BreachFlag, across their GitHub connections. */
export async function listApps(supabase: SupabaseClient): Promise<{ apps: AppRef[]; connected: boolean; error: boolean }> {
  const { data } = await supabase
    .from("github_installations")
    .select("id")
    .is("suspended_at", null)
    .order("created_at");
  const ids = (data ?? []).map((i) => i.id as number);
  let error = false;
  const lists = await Promise.all(
    ids.map((id) =>
      listInstallationRepos(id)
        .then((repos) => repos.map((repo) => ({ repo, installationId: id })))
        .catch(() => ((error = true), [] as AppRef[])),
    ),
  );
  const apps = lists.flat().sort((a, b) => a.repo.full_name.localeCompare(b.repo.full_name));
  return { apps, connected: ids.length > 0, error };
}

export function findApp(apps: AppRef[], owner: string, name: string): AppRef | undefined {
  const full = `${owner}/${name}`.toLowerCase();
  return apps.find((a) => a.repo.full_name.toLowerCase() === full);
}

export function appPath(fullName: string, page = ""): string {
  return `/dashboard/app/${fullName}${page ? `/${page}` : ""}`;
}

/** Recent scans of one app, newest first. */
export async function appScans(supabase: SupabaseClient, repo: string, limit = 30): Promise<ScanRow[]> {
  const { data } = await supabase
    .from("scans")
    .select("id, target, status, created_at, finished_at, installation_id, summary")
    .eq("target", repo)
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<ScanRow[]>();
  return data ?? [];
}

const fileOf = (i: Pick<Issue, "evidence">) => i.evidence?.file ?? "";
export const dismissKey = (checkId: string, file: string) => `${checkId}\u0000${file}`;

/** The issues from an app's latest finished scan, each marked if the user dismissed it. */
export async function latestIssues(supabase: SupabaseClient, repo: string, scan: ScanRow | undefined): Promise<Issue[]> {
  if (!scan) return [];
  const [{ data: findings }, { data: dismissed }] = await Promise.all([
    supabase
      .from("findings")
      .select("id, check_id, severity, title, detail, fix, resolved_at, source, evidence")
      .eq("scan_id", scan.id)
      .returns<Issue[]>(),
    supabase.from("dismissed_issues").select("check_id, file, reason").eq("repo", repo),
  ]);
  const gone = new Map((dismissed ?? []).map((d) => [dismissKey(d.check_id as string, d.file as string), d.reason as string | null]));
  // "No evidence found" results are coverage notes, not issues to act on.
  return (findings ?? [])
    .filter((f) => f.source !== "evidence")
    .map((f) => {
      const key = dismissKey(f.check_id, fileOf(f));
      return { ...f, dismissed: gone.has(key) ? { reason: gone.get(key) ?? null } : null };
    });
}

export const SEVERITY_ORDER: Record<Severity, number> = { high: 0, med: 1, low: 2 };

export function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-GB", { dateStyle: "medium" });
}
