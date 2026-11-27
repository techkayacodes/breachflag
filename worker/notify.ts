import type { SupabaseClient } from "@supabase/supabase-js";
import { changeAlert, sendAlert, type Channel } from "@/lib/alerts/send";

// Sends a scan's new or worse issues to every channel the user connected.
// Push subscriptions the browser has dropped are removed.

export async function notifyChanges(
  db: SupabaseClient,
  scan: { id: string; user_id: string; target: string },
  changes: { new: { title: string }[]; worse: { title: string }[] },
): Promise<number> {
  if (changes.new.length + changes.worse.length === 0) return 0;
  const { data } = await db.from("notification_channels").select("id, kind, target").eq("user_id", scan.user_id);
  const channels = (data ?? []) as Channel[];
  if (!channels.length) return 0;
  const app = scan.target.split("/")[1] ?? scan.target;
  const url = `${process.env.SITE_URL ?? "https://breachflag.com"}/dashboard/scans/${scan.id}`;
  const alert = changeAlert(app, changes, url);
  let sent = 0;
  await Promise.all(
    channels.map(async (c) => {
      const err = await sendAlert(c, alert);
      if (!err) sent++;
      if (err === "gone") await db.from("notification_channels").delete().eq("id", c.id);
      else await db.from("notification_channels").update({ last_error: err }).eq("id", c.id);
    }),
  );
  return sent;
}

/** Weekly email summaries for people who turned them on. Runs once a week per person. */
export async function sendWeeklyEmails(db: SupabaseClient, now = new Date()): Promise<number> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.ALERT_FROM_EMAIL;
  if (!key || !from) return 0;
  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600_000).toISOString();
  const { data: people } = await db
    .from("notification_settings")
    .select("user_id, last_weekly_at")
    .eq("weekly_email", true)
    .or(`last_weekly_at.is.null,last_weekly_at.lt.${weekAgo}`);
  let sent = 0;
  for (const p of people ?? []) {
    const { data: scans } = await db
      .from("scans")
      .select("id, target, summary, created_at")
      .eq("user_id", p.user_id)
      .eq("status", "done")
      .gt("created_at", weekAgo)
      .order("created_at", { ascending: false });
    const latest = new Map<string, { id: string; summary: { counts?: { high: number; med: number; low: number }; changes?: { new: unknown[]; resolved: unknown[] } } }>();
    for (const s of scans ?? []) if (!latest.has(s.target as string)) latest.set(s.target as string, s as never);
    if (!latest.size) continue;
    const site = process.env.SITE_URL ?? "https://breachflag.com";
    const lines = [...latest.entries()].map(([repo, s]) => {
      const c = s.summary.counts ?? { high: 0, med: 0, low: 0 };
      return `${repo.split("/")[1]}: ${c.high} high, ${c.med} medium, ${c.low} low open. ${site}/dashboard/scans/${s.id}`;
    });
    try {
      const { data: u } = await db.auth.admin.getUserById(p.user_id as string);
      const to = u?.user?.email;
      if (!to) continue;
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to,
          subject: "Your BreachFlag weekly summary",
          text: `Here's where your apps stand this week:\n\n${lines.join("\n")}\n\nTurn this email off any time in Settings. BreachFlag runs automated checks. It is not legal advice.`,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        sent++;
        await db.from("notification_settings").update({ last_weekly_at: now.toISOString() }).eq("user_id", p.user_id);
      }
    } catch {
      // try again next time
    }
  }
  return sent;
}
