import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

// Telegram sends messages to the BreachFlag bot here. "/start <code>" from
// the link in Settings connects that chat to the account the code belongs to.

function sameSecret(a: string | null, b: string | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

async function reply(chatId: number, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
    signal: AbortSignal.timeout(8000),
  }).catch(() => {});
}

export async function POST(req: Request) {
  if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token"), process.env.TELEGRAM_WEBHOOK_SECRET)) {
    return new Response("Forbidden", { status: 403 });
  }
  const update = (await req.json().catch(() => null)) as { message?: { chat?: { id?: number; type?: string }; text?: string } } | null;
  const chatId = update?.message?.chat?.id;
  const text = update?.message?.text ?? "";
  if (!chatId) return Response.json({ ok: true });
  const code = text.match(/^\/start\s+([a-f0-9]{24})$/)?.[1];
  if (!code) {
    await reply(chatId, "Hi. To get BreachFlag alerts here, open Settings in BreachFlag and choose Connect Telegram.");
    return Response.json({ ok: true });
  }
  const admin = createAdminClient();
  const { data: link } = await admin.from("telegram_links").select("user_id, created_at").eq("code", code).maybeSingle();
  if (!link || Date.now() - new Date(link.created_at as string).getTime() > 30 * 60_000) {
    await reply(chatId, "That link has expired. Open Settings in BreachFlag and choose Connect Telegram again.");
    return Response.json({ ok: true });
  }
  await admin.from("telegram_links").delete().eq("code", code);
  await admin.from("notification_channels").delete().eq("user_id", link.user_id).eq("kind", "telegram").eq("target->>chatId", String(chatId));
  await admin.from("notification_channels").insert({ user_id: link.user_id, kind: "telegram", target: { chatId }, label: "Telegram" });
  await reply(chatId, "Connected. BreachFlag will message you here when a scan finds something new or worse.");
  return Response.json({ ok: true });
}
