import assert from "node:assert/strict";
import { createHmac, createVerify, generateKeyPairSync } from "node:crypto";
import { test } from "node:test";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
process.env.GITHUB_APP_ID = "12345";
process.env.GITHUB_APP_SLUG = "breachflag";
// Stored the way Vercel might hold it if pasted with \n written out.
process.env.GITHUB_APP_PRIVATE_KEY = privateKey
  .export({ type: "pkcs1", format: "pem" })
  .toString()
  .replace(/\n/g, "\\n");
process.env.GITHUB_WEBHOOK_SECRET = "test-secret";

const load = () => import("../src/lib/github/app");

test("app token is a valid RS256 JWT for our app", async () => {
  const { appJwt } = await load();
  const token = appJwt(1_700_000_000);
  const [header, payload, signature] = token.split(".");
  const verifier = createVerify("RSA-SHA256");
  verifier.update(`${header}.${payload}`);
  assert.ok(verifier.verify(publicKey, Buffer.from(signature, "base64url")));
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  assert.equal(claims.iss, "12345");
  assert.ok(claims.exp - claims.iat <= 600, "GitHub allows at most 10 minutes");
});

test("webhook signature check accepts real and rejects forged requests", async () => {
  const { verifyWebhookSignature } = await load();
  const body = JSON.stringify({ action: "deleted" });
  const good = `sha256=${createHmac("sha256", "test-secret").update(body).digest("hex")}`;
  assert.ok(verifyWebhookSignature(body, good));
  assert.ok(!verifyWebhookSignature(body + " ", good));
  assert.ok(!verifyWebhookSignature(body, "sha256=00"));
  assert.ok(!verifyWebhookSignature(body, null));
});
