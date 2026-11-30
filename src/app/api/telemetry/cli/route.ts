import { NextResponse, type NextRequest } from "next/server";
import { CATALOG } from "@/lib/catalog";
import { createAdminClient } from "@/lib/supabase/admin";

// Anonymous counts from `npx breachflag` (see packages/cli/src/telemetry.ts).
// Only known check IDs and builder names are kept, and the IP address isn't
// stored. Anything that doesn't look right is ignored.

const KNOWN = new Set(CATALOG.map((c) => c.id));
const BUILDERS = new Set(["Lovable", "Base44", "Bolt", "v0", "Replit", "Cursor", "Claude Code", "Windsurf", "Copilot"]);
const count = (n: unknown) => (Number.isInteger(n) && (n as number) >= 0 && (n as number) < 10_000 ? (n as number) : 0);

// A light limit so nobody can flood the public stats: at most 60 reports a
// minute from one address. Addresses are hashed with a random salt that only
// lives in this server instance's memory, never saved anywhere, and the
// counts are thrown away after a minute.
const LIMIT = 60;
const WINDOW_MS = 60_000;
const SALT = crypto.randomUUID();
let windowStart = 0;
let seen = new Map<string, number>();

async function overLimit(ip: string, now = Date.now()): Promise<boolean> {
  if (now - windowStart > WINDOW_MS) {
    windowStart = now;
    seen = new Map();
  }
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(SALT + ip));
  const key = Buffer.from(digest).toString("base64").slice(0, 16);
  const n = (seen.get(key) ?? 0) + 1;
  seen.set(key, n);
  return n > LIMIT;
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  if (ip && (await overLimit(ip))) return new NextResponse(null, { status: 429 });
  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > 20_000) return new NextResponse(null, { status: 413 });
    body = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const version = typeof body.version === "string" && /^\d+\.\d+\.\d+$/.test(body.version) ? body.version : null;
  if (!version) return new NextResponse(null, { status: 400 });
  const list = (v: unknown, allowed: Set<string>) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === "string" && allowed.has(x)))].slice(0, 500) : []);

  await createAdminClient()
    .from("cli_scans")
    .insert({
      version,
      high: count(body.high),
      med: count(body.med),
      low: count(body.low),
      check_ids: list(body.checkIds, KNOWN),
      builders: list(body.builders, BUILDERS),
      agent: body.agent === true,
      ci: body.ci === true,
    })
    .then(() => undefined, () => undefined);
  return new NextResponse(null, { status: 204 });
}
