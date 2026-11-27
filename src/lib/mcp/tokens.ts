import { createHash, randomBytes } from "node:crypto";

// Connection keys look like bf_<32 random characters>. Only the SHA-256 hash is stored.
export function newToken(): { token: string; hash: string; prefix: string } {
  const token = `bf_${randomBytes(24).toString("base64url")}`;
  return { token, hash: hashToken(token), prefix: token.slice(0, 7) };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
