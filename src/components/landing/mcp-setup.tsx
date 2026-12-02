import { CopyButton } from "@/components/copy-button";

// Copy-paste setup for the BreachFlag MCP server. No key needed to try it:
// without Monitoring, the agent gets the free quick check.
const URL = "https://breachflag.com/api/mcp";
const SETUPS = [
  {
    name: "Claude Code",
    where: "Run this in your terminal:",
    text: `claude mcp add --transport http breachflag ${URL}`,
  },
  {
    name: "Cursor and other agents",
    where: "Add this to your mcp.json:",
    text: JSON.stringify({ mcpServers: { breachflag: { url: URL } } }, null, 2),
  },
];

export function McpSetup() {
  return (
    <div className="mt-14 border-t border-zinc-900 pt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <h3 className="text-xl font-semibold">Set it up in one line</h3>
        <p className="text-sm text-zinc-500">No key needed to try it. BreachFlag itself never touches your code.</p>
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {SETUPS.map((s) => (
          <div key={s.name} className="glass flex min-w-0 flex-col rounded-2xl p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-semibold">{s.name}</p>
              <CopyButton text={s.text} />
            </div>
            <p className="mt-1 text-sm text-zinc-400">{s.where}</p>
            <pre className="glass-inset mt-3 flex-1 overflow-x-auto rounded-lg p-3 font-mono text-xs leading-relaxed text-zinc-300">{s.text}</pre>
          </div>
        ))}
      </div>
    </div>
  );
}
