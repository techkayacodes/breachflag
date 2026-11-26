import { areaOf, areaOrder } from "@/lib/areas";
import type { BaselineItem } from "@/lib/baseline-data";
import { setConfirmation } from "../../actions";

const ORDER = { high: 0, med: 1, low: 2 } as const;
const SEVERITY = { high: "High", med: "Medium", low: "Low" } as const;

export function ConfirmList({
  items,
  confirmations,
  repo,
  scanId,
}: {
  items: BaselineItem[];
  confirmations: Record<string, string>;
  repo: string;
  scanId: string;
}) {
  if (items.length === 0) return null;
  const done = items.filter((i) => confirmations[i.id]).length;
  const issues = items.filter((i) => confirmations[i.id] === "issue");
  const groups = new Map<string, BaselineItem[]>();
  for (const i of items) groups.set(areaOf(i.id), [...(groups.get(areaOf(i.id)) ?? []), i]);
  const sorted = [...groups.entries()].sort((a, b) => areaOrder(a[0]) - areaOrder(b[0]));

  return (
    <section className="mt-16 border-t border-zinc-800 pt-10">
      <h2 className="text-2xl font-semibold tracking-tight">Things to confirm</h2>
      <p className="mt-2 text-zinc-400">
        These can&apos;t be checked automatically, so they&apos;re here for you to go
        through. Each one describes a problem: mark it <span className="text-zinc-200">Fine</span> if it
        doesn&apos;t apply to your app, or <span className="text-zinc-200">Needs work</span> if it does.
      </p>
      <p className="mt-4 text-sm text-zinc-300">
        {done} of {items.length} confirmed
        {issues.length > 0 ? `, ${issues.length} marked as needing work` : ""}
      </p>

      {sorted.map(([area, list]) => {
        const open = list.filter((i) => !confirmations[i.id]).length;
        return (
          <details key={area} className="group mt-4 rounded-xl border border-zinc-800">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
              <span className="font-medium">{area}</span>
              <span className="text-sm text-zinc-500">
                {open === 0 ? "All confirmed" : `${open} to confirm`}
                <span aria-hidden="true" className="ml-3 inline-block transition-transform group-open:rotate-90">
                  ›
                </span>
              </span>
            </summary>
            <ul className="divide-y divide-zinc-800 border-t border-zinc-800">
              {[...list]
                .sort((a, b) => ORDER[a.severity] - ORDER[b.severity])
                .map((item) => {
                  const state = confirmations[item.id];
                  return (
                    <li key={item.id} className={`px-5 py-4 ${state === "ok" ? "opacity-50" : ""}`}>
                      <p className="text-sm">
                        <span className={item.severity === "high" ? "font-semibold text-red-500" : "font-semibold text-zinc-300"}>
                          {SEVERITY[item.severity]}
                        </span>
                        <span className="px-2 text-zinc-600" aria-hidden="true">/</span>
                        <span className="text-zinc-500">{item.rule}</span>
                      </p>
                      <p className="mt-1 text-zinc-200">{item.check}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {(["ok", "issue"] as const).map((s) => (
                          <form key={s} action={setConfirmation}>
                            <input type="hidden" name="repo" value={repo} />
                            <input type="hidden" name="check_id" value={item.id} />
                            <input type="hidden" name="status" value={state === s ? "clear" : s} />
                            <input type="hidden" name="back" value={`/dashboard/scans/${scanId}`} />
                            <button
                              type="submit"
                              aria-pressed={state === s}
                              className={`rounded-lg border px-3 py-1 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${
                                state === s
                                  ? s === "ok"
                                    ? "border-white bg-white text-zinc-900"
                                    : "border-red-600 bg-red-950 text-red-100"
                                  : "border-zinc-700 text-zinc-300 hover:bg-zinc-900"
                              }`}
                            >
                              {s === "ok" ? "Fine" : "Needs work"}
                            </button>
                          </form>
                        ))}
                      </div>
                    </li>
                  );
                })}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
