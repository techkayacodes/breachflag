import { AREAS } from "@/lib/areas";
import { BASELINE } from "@/lib/baseline-data";
import { notApplicableReason, RESULT_LABEL, type AppProfile, type Result } from "@/coverage";

const TONE: Record<Result, string> = {
  issue: "text-red-500",
  no_evidence: "text-zinc-200",
  clear: "text-zinc-400",
  na: "text-zinc-600",
  needs_site: "text-zinc-500",
  pending: "text-zinc-500",
};

// The full list of 323 checks with this scan's result for each, by area.
export function AllChecks({ results, profile }: { results: Record<string, Result>; profile: AppProfile }) {
  return (
    <section className="mt-12">
      <h2 className="text-lg font-semibold">Every check we ran</h2>
      <p className="mt-1 text-sm text-zinc-400">
        The result of each of the 323 checks for this app. &quot;No issue found&quot; means our check found nothing,
        not that you&apos;re compliant.
      </p>
      <div className="mt-4 divide-y divide-zinc-800 rounded-xl border border-zinc-800">
        {AREAS.map((area) => {
          const items = BASELINE.filter((b) => b.id.startsWith(`${area.prefix}-`));
          const issues = items.filter((b) => results[b.id] === "issue" || results[b.id] === "no_evidence").length;
          return (
            <details key={area.prefix} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 hover:bg-zinc-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-600">
                <span className="font-medium">{area.name}</span>
                <span className="text-sm text-zinc-500">
                  {items.length} checks{issues ? `, ${issues} to look at` : ""}
                  <span aria-hidden="true" className="ml-2 inline-block transition-transform group-open:rotate-90 motion-reduce:transition-none">
                    ›
                  </span>
                </span>
              </summary>
              <ul className="space-y-3 px-5 pb-5 pt-1">
                {items.map((b) => {
                  const r = results[b.id] ?? "pending";
                  const reason = r === "na" ? notApplicableReason(b.id, profile) : null;
                  return (
                    <li key={b.id} className="text-sm">
                      <p className="text-zinc-300">{b.check}</p>
                      <p className="mt-0.5 text-xs">
                        <span className={`font-medium ${TONE[r]}`}>{RESULT_LABEL[r]}</span>
                        {reason && <span className="text-zinc-600">. {reason}</span>}
                        <span className="text-zinc-600">. {b.rule}</span>
                      </p>
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </div>
    </section>
  );
}
