import { test } from "node:test";
import assert from "node:assert/strict";
import { changeAlert, sendAlert, validWebhook } from "../src/lib/alerts/send";

test("webhook addresses are checked", () => {
  assert.ok(validWebhook("slack", "https://hooks.slack.com/services/T000/B000/XXXX"));
  assert.ok(!validWebhook("slack", "https://evil.example/hooks.slack.com/services/x"));
  assert.ok(validWebhook("discord", "https://discord.com/api/webhooks/123/abc_DEF-1"));
  assert.ok(!validWebhook("discord", "http://discord.com/api/webhooks/123/abc"));
});

test("alerts go to Slack, Discord and Telegram in the right shape", async () => {
  const alert = changeAlert("my-app", { new: [{ title: "Key in the code" }], worse: [{ title: "Table open" }] }, "https://breachflag.com/dashboard/scans/1");
  assert.equal(alert.title, "BreachFlag: 2 new issues in my-app");
  assert.doesNotMatch(JSON.stringify(alert), /—/);
  const sent: { url: string; body: Record<string, unknown> }[] = [];
  const f = (async (url: string, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    return new Response("ok");
  }) as typeof fetch;
  assert.equal(await sendAlert({ id: "1", kind: "slack", target: { url: "https://hooks.slack.com/services/T/B/X" } }, alert, f), null);
  assert.equal(await sendAlert({ id: "2", kind: "discord", target: { url: "https://discord.com/api/webhooks/1/abc" } }, alert, f), null);
  process.env.TELEGRAM_BOT_TOKEN = "123:abc";
  assert.equal(await sendAlert({ id: "3", kind: "telegram", target: { chatId: 42 } }, alert, f), null);
  delete process.env.TELEGRAM_BOT_TOKEN;
  assert.match(String(sent[0].body.text), /Worse: Table open/);
  assert.deepEqual(sent[1].body.allowed_mentions, { parse: [] }, "no @everyone pings");
  assert.equal(sent[2].body.chat_id, 42);
  assert.equal(await sendAlert({ id: "4", kind: "slack", target: { url: "https://evil.example" } }, alert, f), "That webhook address isn't valid");
});
