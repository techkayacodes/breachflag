"use client";

import { useState } from "react";
import { createAgentKey } from "./alert-actions";

const SITE = typeof window === "undefined" ? "https://breachflag.com" : window.location.origin;

function Copyable({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-zinc-300">{label}</p>
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(() => {})}
          className="text-xs text-zinc-400 underline underline-offset-4 hover:text-white"
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="mt-1 overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300">{text}</pre>
    </div>
  );
}

// Creates a connection key and shows how to add BreachFlag to Claude, Cursor or any MCP client.
export function AgentConnect() {
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const url = `${SITE}/api/mcp`;
  const key = token ?? "bf_YOUR_KEY";

  async function create() {
    setBusy(true);
    const res = await createAgentKey("Coding agent");
    setBusy(false);
    if (res.token) setToken(res.token);
    else setError(res.error ?? "Something went wrong.");
  }

  return (
    <div className="rounded-lg border border-zinc-800 p-4">
      {!token ? (
        <>
          <button
            type="button"
            onClick={create}
            disabled={busy}
            className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-zinc-200 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            {busy ? "Creating…" : "Create a connection key"}
          </button>
          {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}
        </>
      ) : (
        <p role="status" className="rounded-lg bg-zinc-900 p-3 text-sm text-zinc-200">
          Your key is in the commands below. Copy it now: we only store a scrambled version, so it can&apos;t be shown again.
        </p>
      )}
      <Copyable label="Claude Code (run in your project folder)" text={`claude mcp add --transport http breachflag ${url} --header "Authorization: Bearer ${key}"`} />
      <Copyable
        label="Cursor, Windsurf and other agents (add to mcp.json)"
        text={JSON.stringify({ mcpServers: { breachflag: { url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2)}
      />
      <Copyable
        label="So your agent tells you about new issues when you open it (add to CLAUDE.md, AGENTS.md or .cursorrules)"
        text="At the start of each session, call the BreachFlag list_apps tool. If this app has new or worse issues, tell me in one or two sentences and offer to fix them with get_fix_prompt. After fixing, push and call rescan."
      />
    </div>
  );
}
