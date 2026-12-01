import { createAdminClient } from "@/lib/supabase/admin";
import { error, handle, type RpcRequest } from "@/lib/mcp/rpc";
import { hashToken } from "@/lib/mcp/tokens";

// BreachFlag MCP server (Streamable HTTP, stateless, JSON responses).
// Connect with a key from Settings: Authorization: Bearer bf_...
// Without a key it still connects: every tool answers that Monitoring is
// needed, then hands the agent the free quick check (npx breachflag).

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function userFor(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.match(/^Bearer\s+(bf_[A-Za-z0-9_-]{20,})$/)?.[1];
  if (!token) return null;
  const db = createAdminClient();
  const { data } = await db.from("api_tokens").select("id, user_id").eq("token_hash", hashToken(token)).maybeSingle();
  if (!data) return null;
  await db.from("api_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return data.user_id as string;
}

export async function POST(req: Request) {
  const hasKey = Boolean(req.headers.get("authorization"));
  const userId = hasKey ? await userFor(req) : null;
  // A key that's there but wrong is an error, so people notice; no key at all is a guest.
  if (hasKey && !userId) {
    return new Response(JSON.stringify(error(null, -32001, "Missing or invalid BreachFlag connection key. Create one in BreachFlag Settings.")), {
      status: 401,
      headers: { "Content-Type": "application/json", "WWW-Authenticate": 'Bearer realm="breachflag"' },
    });
  }
  const body = (await req.json().catch(() => null)) as RpcRequest | RpcRequest[] | null;
  if (!body) return json(error(null, -32700, "Parse error"), 400);
  if (Array.isArray(body)) {
    const replies = (await Promise.all(body.map((m) => handle(m, userId)))).filter(Boolean);
    return replies.length ? json(replies) : new Response(null, { status: 202 });
  }
  const reply = await handle(body, userId);
  return reply ? json(reply) : new Response(null, { status: 202 });
}

export async function GET() {
  // No server-initiated stream: this server only answers requests.
  return new Response("Method not allowed", { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
