import Link from "next/link";
import type { ReactNode } from "react";
import type { Stats } from "@/lib/admin-stats";

// The shareable top of the stats page: counts and percentages only.

export function Tile({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl p-4 glass">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-xs text-zinc-500">{sub}</p>}
    </div>
  );
}

function Bar({ pct }: { pct: number }) {
  return (
    <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
      <span className="block h-full rounded-full bg-red-600" style={{ width: `${pct}%` }} />
    </span>
  );
}

export const n = (x: number) => x.toLocaleString("en-GB");

export function PublicStats({ stats }: { stats: Stats }) {
  const p = stats.public;
  return (
    <section aria-labelledby="public-stats">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 id="public-stats" className="text-2xl font-semibold tracking-tight">
          BreachFlag in numbers
        </h1>
        <p className="text-xs text-zinc-500">
          Safe to share: counts and percentages only. {new Date(p.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" })}
        </p>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="Scans run" value={n(p.totalScans)} sub={`${n(p.fullScans)} full, ${n(p.cliScans)} free CLI`} />
        <Tile label="Scans this week" value={n(p.scansThisWeek)} />
        <Tile label="Apps checked" value={n(p.appsChecked)} />
        <Tile label="Issues on a first scan" value={p.avgIssues} sub="average per app" />
        <Tile label="Apps with a high issue" value={`${p.pctWithHigh}%`} sub={p.issuesFixed ? `${n(p.issuesFixed)} issues fixed since` : undefined} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-300">Percentage of apps with…</h2>
          <ul className="mt-3 space-y-2.5">
            {p.headlines.map((h) => (
              <li key={h.label}>
                <p className="flex justify-between gap-3 text-sm">
                  <span>{h.label}</span>
                  <span className="font-semibold">{h.pct}%</span>
                </p>
                <Bar pct={h.pct} />
              </li>
            ))}
          </ul>
          {p.rising && (
            <p className="mt-5 rounded-lg p-3 text-sm glass">
              <span className="text-zinc-500">Rising this week: </span>
              <Link href={p.rising.href} className="underline underline-offset-4">
                {p.rising.title}
              </Link>{" "}
              <span className="text-zinc-500">
                ({p.rising.lastWeek} → {p.rising.week} apps)
              </span>
            </p>
          )}
          {p.builders.length > 0 && (
            <div className="mt-5">
              <h2 className="text-sm font-semibold text-zinc-300">By AI builder</h2>
              <table className="mt-2 w-full text-sm">
                <thead className="text-left text-xs text-zinc-500">
                  <tr>
                    <th className="pb-1 font-normal">Builder</th>
                    <th className="pb-1 text-right font-normal">Apps</th>
                    <th className="pb-1 text-right font-normal">Issues avg</th>
                    <th className="pb-1 text-right font-normal">With a high issue</th>
                  </tr>
                </thead>
                <tbody>
                  {p.builders.slice(0, 6).map((b) => (
                    <tr key={b.name} className="border-t border-zinc-800">
                      <td className="py-1">{b.name}</td>
                      <td className="py-1 text-right">{n(b.apps)}</td>
                      <td className="py-1 text-right">{b.avgIssues}</td>
                      <td className="py-1 text-right">{b.pctHigh}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div>
          <h2 className="text-sm font-semibold text-zinc-300">Most common issues</h2>
          <table className="mt-3 w-full text-sm">
            <thead className="text-left text-xs text-zinc-500">
              <tr>
                <th className="pb-2 font-normal">Issue</th>
                <th className="pb-2 text-right font-normal">Apps</th>
                <th className="pb-2 pl-4 text-right font-normal whitespace-nowrap">7 days</th>
              </tr>
            </thead>
            <tbody>
              {p.issues.slice(0, 9).map((i) => (
                <tr key={i.id} className="border-t border-zinc-800">
                  <td className="py-1.5 pr-3">
                    <Link href={i.href} className="hover:underline">
                      {i.title}
                    </Link>
                  </td>
                  <td className="py-1.5 pl-3 text-right whitespace-nowrap">
                    {n(i.apps)} <span className="text-zinc-500">({i.pct}%)</span>
                  </td>
                  <td className="py-1.5 pl-4 text-right whitespace-nowrap">
                    {i.week}
                    <span className="ml-1 text-zinc-500">{i.week > i.lastWeek ? "▲ up" : i.week < i.lastWeek ? "▼ down" : ""}</span>
                  </td>
                </tr>
              ))}
              {!p.issues.length && (
                <tr>
                  <td colSpan={3} className="py-3 text-zinc-500">
                    No issues counted yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {p.issues.length > 9 && (
        <details className="mt-6 text-sm">
          <summary className="cursor-pointer text-zinc-400 hover:text-white">Every issue found ({p.issues.length})</summary>
          <ul className="mt-3 columns-1 gap-6 md:columns-2">
            {p.issues.map((i) => (
              <li key={i.id} className="flex justify-between gap-3 border-b border-zinc-900 py-1">
                <Link href={i.href} className="hover:underline">
                  <span className="text-zinc-500">{i.id}</span> {i.title}
                </Link>
                <span className="whitespace-nowrap">{n(i.apps)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

