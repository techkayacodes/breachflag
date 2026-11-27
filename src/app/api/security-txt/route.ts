import { BUSINESS } from "@/lib/business";

// Served at /.well-known/security.txt (see next.config.ts) so people who find
// a security problem know how to report it privately.
export function GET() {
  if (!BUSINESS.email) return new Response("Not found", { status: 404 });
  const expires = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 0, 1)).toISOString();
  return new Response(
    `Contact: mailto:${BUSINESS.email}\nExpires: ${expires}\nPreferred-Languages: en\nCanonical: https://breachflag.com/.well-known/security.txt\n`,
    { headers: { "content-type": "text/plain; charset=utf-8" } },
  );
}
