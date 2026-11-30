import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Merges are grouped: a merge scan waits this long, and each new merge in
// that time pushes the start back, so a burst of merges becomes one scan.
export const MERGE_WAIT_MINUTES = 10;
// Most automatic scans (merges and daily checks) one app gets in 24 hours.
// "Scan again" isn't limited. Keeps the cost of very busy repositories down.
export const AUTO_SCANS_PER_DAY = 10;

type Trigger = "manual" | "push" | "daily";

/**
 * Adds a scan to the queue for the scan server, or returns the one already
 * waiting for that repository. Callers must have checked that the user owns
 * the installation and shared the repository.
 *
 * Merges ("push"): wait MERGE_WAIT_MINUTES (resetting the wait if one is
 * already waiting), queue a fresh scan even while one is running so the new
 * code is always checked, and stop after AUTO_SCANS_PER_DAY in a day.
 */
export async function queueScan(
  admin: SupabaseClient,
  {
    userId,
    installationId,
    repo,
    trigger = "manual",
    now = new Date(),
  }: { userId: string; installationId: number; repo: string; trigger?: Trigger; now?: Date },
): Promise<string | null> {
  const { data: active } = await admin
    .from("scans")
    .select("id, status")
    .eq("user_id", userId)
    .eq("target", repo)
    .in("status", ["queued", "running"]);
  const waiting = (active ?? []).find((s) => s.status === "queued");
  const running = (active ?? []).find((s) => s.status === "running");
  const notBefore = trigger === "push" ? new Date(now.getTime() + MERGE_WAIT_MINUTES * 60_000).toISOString() : null;

  if (waiting) {
    if (notBefore) await admin.from("scans").update({ not_before: notBefore }).eq("id", waiting.id);
    // Someone pressed Scan again: start the waiting scan now.
    if (trigger === "manual") await admin.from("scans").update({ not_before: null }).eq("id", waiting.id);
    return waiting.id as string;
  }
  // A scan is already running. Merges still queue the next one, since the
  // running scan may have started before this code arrived.
  if (running && trigger !== "push") return running.id as string;

  if (trigger === "push" && (await autoScansToday(admin, userId, repo, now)) >= AUTO_SCANS_PER_DAY) return null;

  const { data, error } = await admin
    .from("scans")
    .insert({
      user_id: userId,
      target_type: "repo",
      target: repo,
      level: "full",
      status: "queued",
      installation_id: installationId,
      summary: { trigger },
      ...(notBefore ? { not_before: notBefore } : {}),
    })
    .select("id")
    .single();
  if (error || !data) return null;
  return data.id as string;
}

/** How many automatic scans (merges and daily checks) an app had in the last 24 hours. */
async function autoScansToday(admin: SupabaseClient, userId: string, repo: string, now: Date): Promise<number> {
  const since = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const { count } = await admin
    .from("scans")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("target", repo)
    .in("summary->>trigger", ["push", "daily"])
    .gte("created_at", since);
  return count ?? 0;
}
