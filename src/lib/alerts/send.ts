import webpush from "web-push";

// Sends one alert to one channel. Used by the scan server and the "send a
// test alert" button. Never throws: returns an error message instead.

export type Channel = { id: string; kind: "push" | "slack" | "discord" | "telegram"; target: Record<string, unknown> };
export type Alert = { title: string; lines: string[]; url: string };

const SLACK_HOOK = /^https:\/\/hooks\.slack\.com\/services\/[A-Za-z0-9/_-]+$/;
const DISCORD_HOOK = /^https:\/\/(discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/;

export function validWebhook(kind: "slack" | "discord", url: string): boolean {
  return (kind === "slack" ? SLACK_HOOK : DISCORD_HOOK).test(url.trim());
}

export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

export async function sendAlert(channel: Channel, alert: Alert, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const text = [alert.title, ...alert.lines.map((l) => `• ${l}`), alert.url].join("\n");
  try {
    if (channel.kind === "push") {
      if (!pushConfigured()) return "Push isn't set up on the server";
      webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:hello@breachflag.com", process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
      await webpush.sendNotification(
        channel.target as unknown as webpush.PushSubscription,
        JSON.stringify({ title: alert.title, body: alert.lines.slice(0, 3).join("\n"), url: alert.url }),
        { TTL: 24 * 3600, urgency: "high" },
      );
      return null;
    }
    if (channel.kind === "slack" || channel.kind === "discord") {
      const url = String(channel.target.url ?? "");
      if (!validWebhook(channel.kind, url)) return "That webhook address isn't valid";
      const body =
        channel.kind === "slack"
          ? { text, unfurl_links: false }
          : { content: text.slice(0, 1900), allowed_mentions: { parse: [] } };
      const res = await fetchFn(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(10_000) });
      return res.ok ? null : `${channel.kind} replied ${res.status}`;
    }
    if (channel.kind === "telegram") {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) return "Telegram isn't set up on the server";
      const res = await fetchFn(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: channel.target.chatId, text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok ? null : `Telegram replied ${res.status}`;
    }
    return "Unknown channel";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    return e instanceof Error ? e.message.slice(0, 200) : "Failed";
  }
}

/** The alert for a scan's changes, in plain words. */
export function changeAlert(app: string, changes: { new: { title: string }[]; worse: { title: string }[] }, url: string): Alert {
  const n = changes.new.length + changes.worse.length;
  return {
    title: `BreachFlag: ${n} new issue${n === 1 ? "" : "s"} in ${app}`,
    lines: [...changes.worse.map((c) => `Worse: ${c.title}`), ...changes.new.map((c) => c.title)].slice(0, 5),
    url,
  };
}
