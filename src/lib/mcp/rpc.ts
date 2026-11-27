import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { callTool, SERVER_INSTRUCTIONS, TOOLS } from "./tools";

// JSON-RPC handling for the BreachFlag MCP server.

export const PROTOCOL = "2025-06-18";
export type RpcRequest = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
export const error = (id: RpcRequest["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

export async function handle(msg: RpcRequest, userId: string, db: () => SupabaseClient = createAdminClient): Promise<unknown | null> {
  const { id, method, params } = msg;
  if (id === undefined) return null; // notifications get no reply
  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: typeof params?.protocolVersion === "string" ? params.protocolVersion : PROTOCOL,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "breachflag", title: "BreachFlag", version: "1.0.0" },
          instructions: SERVER_INSTRUCTIONS,
        },
      };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    case "tools/call": {
      const name = String(params?.name ?? "");
      if (!TOOLS.some((t) => t.name === name)) return error(id, -32602, `Unknown tool: ${name}`);
      try {
        const text = await callTool(db(), userId, name, (params?.arguments as Record<string, unknown>) ?? {});
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text }], isError: false } };
      } catch {
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: "BreachFlag couldn't answer that just now. Try again in a minute." }], isError: true } };
      }
    }
    default:
      return error(id, -32601, `Method not found: ${method}`);
  }
}

