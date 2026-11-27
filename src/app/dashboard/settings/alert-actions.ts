"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sendAlert, validWebhook, type Channel } from "@/lib/alerts/send";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Alert channels and settings. Writes go through the admin client after
// checking who's signed in; users can only ever touch their own rows.

async function currentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return user;
}

const back = (q: string) => redirect(`/dashboard/settings?alerts=${q}#alerts`);

export async function savePushSubscription(subscription: unknown): Promise<{ ok: boolean }> {
  const user = await currentUser();
  const sub = subscription as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!sub?.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) return { ok: false };
  const admin = createAdminClient();
  // One row per browser: replace an existing subscription for the same endpoint.
  await admin.from("notification_channels").delete().eq("user_id", user.id).eq("kind", "push").eq("target->>endpoint", sub.endpoint);
  const { error } = await admin.from("notification_channels").insert({
    user_id: user.id,
    kind: "push",
    target: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
    label: "This browser",
  });
  revalidatePath("/dashboard/settings");
  return { ok: !error };
}

export async function addWebhook(formData: FormData) {
  const user = await currentUser();
  const kind = String(formData.get("kind")) as "slack" | "discord";
  const url = String(formData.get("url") ?? "").trim();
  if (!["slack", "discord"].includes(kind) || !validWebhook(kind, url)) back(`bad-${kind}`);
  const admin = createAdminClient();
  const { error } = await admin.from("notification_channels").insert({ user_id: user.id, kind, target: { url }, label: kind === "slack" ? "Slack" : "Discord" });
  if (error) back("error");
  back(`added-${kind}`);
}

export async function connectTelegram() {
  const user = await currentUser();
  const bot = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME;
  if (!bot || !process.env.TELEGRAM_BOT_TOKEN) back("no-telegram");
  const code = randomBytes(12).toString("hex");
  const admin = createAdminClient();
  await admin.from("telegram_links").delete().eq("user_id", user.id);
  await admin.from("telegram_links").insert({ code, user_id: user.id });
  redirect(`https://t.me/${bot}?start=${code}`);
}

export async function removeChannel(formData: FormData) {
  const user = await currentUser();
  const id = String(formData.get("id") ?? "");
  await createAdminClient().from("notification_channels").delete().eq("id", id).eq("user_id", user.id);
  back("removed");
}

export async function testChannel(formData: FormData) {
  const user = await currentUser();
  const id = String(formData.get("id") ?? "");
  const admin = createAdminClient();
  const { data } = await admin.from("notification_channels").select("id, kind, target").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!data) back("error");
  const err = await sendAlert(data as Channel, {
    title: "BreachFlag test alert",
    lines: ["Alerts are working. You'll hear from us here when a scan finds something new or worse."],
    url: `${process.env.SITE_URL ?? "https://breachflag.com"}/dashboard`,
  });
  await admin.from("notification_channels").update({ last_error: err }).eq("id", id);
  back(err ? "test-failed" : "test-sent");
}

export async function setWeeklyEmail(formData: FormData) {
  const user = await currentUser();
  const on = formData.get("weekly") === "on";
  await createAdminClient().from("notification_settings").upsert({ user_id: user.id, weekly_email: on, updated_at: new Date().toISOString() });
  back(on ? "weekly-on" : "weekly-off");
}

export async function createAgentKey(name: string): Promise<{ token?: string; error?: string }> {
  const user = await currentUser();
  const { newToken } = await import("@/lib/mcp/tokens");
  const { token, hash, prefix } = newToken();
  const { error } = await createAdminClient()
    .from("api_tokens")
    .insert({ user_id: user.id, name: name.trim().slice(0, 40) || "Coding agent", token_hash: hash, prefix });
  if (error) return { error: "Couldn't create a key just now. Please try again." };
  revalidatePath("/dashboard/settings");
  return { token };
}

export async function revokeAgentKey(formData: FormData) {
  const user = await currentUser();
  await createAdminClient().from("api_tokens").delete().eq("id", String(formData.get("id") ?? "")).eq("user_id", user.id);
  redirect("/dashboard/settings?alerts=key-revoked#agents");
}
