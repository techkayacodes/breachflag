import type { SupabaseClient } from "@supabase/supabase-js";
import { billingOn } from "../src/lib/billing-mode";

// Daily watching for apps on the monthly plan. Once an app's last scan is
// more than a day old, queue a fresh one. Code changes are already scanned on
// every push; the daily scan catches what changes without a push: the live
// site, certificates and domains, new vulnerabilities in packages, and
// updated rules. With billing off, every app that has been scanned is watched.

const DAY_MS = 24 * 3600_000;

export type WatchedApp = { user_id: string; repo: string };

export async function queueDailyScans(db: SupabaseClient, now = new Date()): Promise<number> {
  const apps = billingOn() ? await monthlyApps(db, now) : await scannedApps(db);
  let queued = 0;
  for (const app of apps) {
    const { data: last } = await db
      .from("scans")
      .select("id, status, created_at, installation_id")
      .eq("user_id", app.user_id)
      .eq("target", app.repo)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!last?.installation_id) continue; // never scanned: nothing to watch yet
    if (last.status === "queued" || last.status === "running") continue;
    if (now.getTime() - new Date(last.created_at as string).getTime() < DAY_MS - 30 * 60_000) continue;
    const { data: inst } = await db
      .from("github_installations")
      .select("id, suspended_at")
      .eq("id", last.installation_id)
      .eq("user_id", app.user_id)
      .maybeSingle();
    if (!inst || inst.suspended_at) continue;
    const { error } = await db.from("scans").insert({
      user_id: app.user_id,
      target_type: "repo",
      target: app.repo,
      level: "full",
      status: "queued",
      installation_id: last.installation_id,
      summary: { trigger: "daily" },
    });
    if (!error) queued++;
  }
  return queued;
}

async function monthlyApps(db: SupabaseClient, now: Date): Promise<WatchedApp[]> {
  const { data } = await db
    .from("entitlements")
    .select("user_id, repo")
    .eq("plan", "monthly")
    .in("status", ["active", "trialing", "past_due"])
    .gt("paid_until", now.toISOString());
  return (data ?? []) as WatchedApp[];
}

/** Every repo someone has scanned, once each. */
async function scannedApps(db: SupabaseClient): Promise<WatchedApp[]> {
  const { data } = await db
    .from("scans")
    .select("user_id, target")
    .eq("target_type", "repo")
    .not("installation_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(5000);
  const seen = new Map<string, WatchedApp>();
  for (const r of (data ?? []) as { user_id: string; target: string }[]) {
    const key = `${r.user_id}:${r.target}`;
    if (!seen.has(key)) seen.set(key, { user_id: r.user_id, repo: r.target });
  }
  return [...seen.values()];
}

export type Change = { checkId: string; title: string; severity: "high" | "med" | "low" };
export type Changes = { new: Change[]; resolved: Change[]; worse: Change[]; previousScanId: string | null };

const RANK = { high: 0, med: 1, low: 2 } as const;

/** What changed since the app's previous finished scan. */
export async function changesSince(
  db: SupabaseClient,
  scan: { id: string; user_id: string; target: string },
  current: { checkId: string; title: string; severity: "high" | "med" | "low"; source?: string }[],
): Promise<Changes> {
  const { data: prev } = await db
    .from("scans")
    .select("id")
    .eq("user_id", scan.user_id)
    .eq("target", scan.target)
    .eq("status", "done")
    .neq("id", scan.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!prev) return { new: [], resolved: [], worse: [], previousScanId: null };
  const { data: rows } = await db.from("findings").select("check_id, title, severity, source, resolved_at").eq("scan_id", prev.id);
  return diffFindings(
    (rows ?? []).map((r) => ({ checkId: r.check_id as string, title: r.title as string, severity: r.severity as Change["severity"], source: r.source as string })),
    current,
    prev.id as string,
  );
}

/** Pure comparison, exported for tests. "No evidence" items never count as new alerts. */
export function diffFindings(
  before: { checkId: string; title: string; severity: Change["severity"]; source?: string }[],
  after: { checkId: string; title: string; severity: Change["severity"]; source?: string }[],
  previousScanId: string | null = null,
): Changes {
  const real = (l: typeof before) => l.filter((f) => f.source !== "evidence");
  const b = real(before);
  const a = real(after);
  const key = (f: { checkId: string; title: string }) => `${f.checkId}|${f.title}`;
  const beforeKeys = new Set(b.map(key));
  const afterIds = new Set(a.map((f) => f.checkId));
  const beforeWorst = new Map<string, Change["severity"]>();
  for (const f of b) {
    const cur = beforeWorst.get(f.checkId);
    if (!cur || RANK[f.severity] < RANK[cur]) beforeWorst.set(f.checkId, f.severity);
  }
  const pick = (f: Change): Change => ({ checkId: f.checkId, title: f.title, severity: f.severity });
  const fresh = a.filter((f) => !beforeKeys.has(key(f)) && !beforeWorst.has(f.checkId)).map(pick);
  const worse = a.filter((f) => beforeWorst.has(f.checkId) && RANK[f.severity] < RANK[beforeWorst.get(f.checkId)!]).map(pick);
  const resolved = [...new Map(b.filter((f) => !afterIds.has(f.checkId)).map((f) => [f.checkId, pick(f)])).values()];
  return { new: fresh, resolved, worse, previousScanId };
}
