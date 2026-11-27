import type { SupabaseClient } from "@supabase/supabase-js";

// New issues since the previous scan, and an optional email about them.

export async function newIssuesSince(
  db: SupabaseClient,
  scan: { id: string; user_id: string; target: string },
  current: { checkId: string; title: string }[],
): Promise<{ count: number; titles: string[]; previousScanId: string | null }> {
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
  if (!prev) return { count: 0, titles: [], previousScanId: null };
  const { data: before } = await db.from("findings").select("check_id, title").eq("scan_id", prev.id);
  const seen = new Set((before ?? []).map((f) => `${f.check_id}|${f.title}`));
  const fresh = current.filter((f) => !seen.has(`${f.checkId}|${f.title}`));
  return { count: fresh.length, titles: fresh.map((f) => f.title), previousScanId: prev.id as string };
}

/** Sends a short alert through Resend, if it's configured. Never throws. */
export async function emailNewIssues(
  db: SupabaseClient,
  scan: { id: string; user_id: string; target: string },
  titles: string[],
): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.ALERT_FROM_EMAIL;
  if (!key || !from || titles.length === 0) return;
  try {
    const { data } = await db.auth.admin.getUserById(scan.user_id);
    const to = data?.user?.email;
    if (!to) return;
    const app = scan.target.split("/")[1];
    const link = `${process.env.SITE_URL ?? "https://breachflag.com"}/dashboard/scans/${scan.id}`;
    const list = titles.slice(0, 10).map((t) => `- ${t}`).join("\n");
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to,
        subject: `${titles.length} new issue${titles.length === 1 ? "" : "s"} found in ${app}`,
        text: `Your latest code change to ${app} introduced ${titles.length} new issue${titles.length === 1 ? "" : "s"}:\n\n${list}${titles.length > 10 ? "\n- and more" : ""}\n\nSee the report and fix them: ${link}\n\nYou're getting this because ${app} is on the BreachFlag monthly plan. Manage alerts and billing in Settings.\nBreachFlag runs automated checks. It is not legal advice.`,
      }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    // Alerts are a nice-to-have; the report already shows the new issues.
  }
}
