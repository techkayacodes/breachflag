import type { DatedUpdate } from "@/lib/regulations/gate";
import { countdown, formatDay } from "@/lib/regulations/load";
import { areaOf } from "@/lib/areas";

// One rule change: date, region, title, summary and its sources.
export function RuleChange({ item, children }: { item: DatedUpdate; children?: React.ReactNode }) {
  return (
    <article className="glass flex flex-col rounded-2xl p-6">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-500">
        <time dateTime={item.published_on}>{formatDay(item.published_on)}</time>
        <span aria-hidden="true">·</span>
        <span>{item.region}</span>
        {item.effective_on && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              {item.days_until ? "Takes effect" : "In effect from"} {formatDay(item.effective_on)}
            </span>
          </>
        )}
        {item.days_until !== null && (
          <span className="rounded-full border border-red-600/50 px-2 py-0.5 text-red-400">{countdown(item.days_until)}</span>
        )}
      </p>
      <h3 className="mt-3 font-semibold leading-snug">{item.title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-zinc-400">{item.summary}</p>
      {item.areas.length > 0 && (
        <p className="mt-3 flex flex-wrap gap-1.5">
          {[...new Set(item.areas.map((a) => areaOf(`${a}-00`)))].map((name) => (
            <span key={name} className="rounded-full border border-zinc-800 px-2 py-0.5 text-xs text-zinc-400">
              {name}
            </span>
          ))}
        </p>
      )}
      {children}
      <p className="mt-auto pt-4 text-xs text-zinc-500">
        Sources:{" "}
        {item.sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && ", "}
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-white">
              {s.publisher}
            </a>
          </span>
        ))}
      </p>
    </article>
  );
}

export const RULE_NOTE = "Summaries are written automatically from official and trusted sources and checked against them. They aren't legal advice.";
