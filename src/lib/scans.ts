import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Adds a scan to the queue for the scan server, or returns the one already
 * waiting or running for that repository. Callers must have checked that the
 * user owns the installation and shared the repository.
 */
export async function queueScan(
  admin: SupabaseClient,
  {
    userId,
    installationId,
    repo,
    trigger = "manual",
  }: { userId: string; installationId: number; repo: string; trigger?: "manual" | "push" | "daily" },
): Promise<string | null> {
  const { data: active } = await admin
    .from("scans")
    .select("id")
    .eq("user_id", userId)
    .eq("target", repo)
    .in("status", ["queued", "running"])
    .limit(1)
    .maybeSingle();
  if (active) return active.id as string;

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
    })
    .select("id")
    .single();
  if (error || !data) return null;
  return data.id as string;
}
