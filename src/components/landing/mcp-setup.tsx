import { CopyButton } from "@/components/copy-button";

// Copy-paste setup for the BreachFlag MCP server. No key needed to try it:
// without Monitoring, the agent gets the free quick check.
const URL = "https://breachflag.com/api/mcp";
const LINES = [
  { label: "Claude Code", text: `claude mcp add --transport http breachflag ${URL}` },
  { label: "Cursor and others (mcp.json)", text: JSON.stringify({ mcpServers: { breachflag: { url: URL } } }) },
];

export function McpSetup() {
  return (
    <div className="mt-8 space-y-3">
      {LINES.map((l) => (
        <div key={l.label}>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-zinc-400">{l.label}</p>
            <CopyButton text={l.text} />
          </div>
          <pre className="mt-1.5 overflow-x-auto rounded-lg p-3 text-xs text-zinc-300 glass-inset">{l.text}</pre>
        </div>
      ))}
    </div>
  );
}
