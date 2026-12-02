import type { Severity } from "@/lib/dashboard-data";

// "Since the last scan": what's new, what got worse and what was fixed.
// Used on the scan report and on each app's overview.

export type Change = { checkId: string; title: string; severity: Severity };

const TRIGGER: Record<string, string> = { push: "your latest code change", daily: "today's daily check", manual: "this scan" };

export function Changes({ changes, trigger, className = "mt-6" }: { changes: { new: Change[]; resolved: Change[]; worse: Change[] }; trigger?: string; className?: string }) {
  const { new: fresh, resolved, worse } = changes;
  if (!fresh.length && !resolved.length && !worse.length) {
    return <p className={`${className} text-sm text-zinc-400`}>No change since the last scan.</p>;
  }
  const group = (label: string, list: Change[], tone: string) =>
    list.length ? (
      <div>
        <p className={`text-sm font-medium ${tone}`}>
          {label} ({list.length})
        </p>
        <ul className="mt-1 space-y-0.5 text-sm text-zinc-300">
          {list.slice(0, 6).map((c) => (
            <li key={`${c.checkId}${c.title}`}>{c.title}</li>
          ))}
          {list.length > 6 && <li className="text-zinc-500">and {list.length - 6} more</li>}
        </ul>
      </div>
    ) : null;
  return (
    <div className={`glass ${className} rounded-xl p-5`}>
      <p className="font-medium">Since the last scan</p>
      <p className="mt-0.5 text-sm text-zinc-500">Found by {TRIGGER[trigger ?? "manual"] ?? "this scan"}.</p>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        {group("New", fresh, "text-red-500")}
        {group("Got worse", worse, "text-red-400")}
        {group("Fixed", resolved, "text-zinc-200")}
      </div>
    </div>
  );
}
