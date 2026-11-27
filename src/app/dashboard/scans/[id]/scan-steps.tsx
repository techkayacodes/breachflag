export type Step = { label: string; status: "running" | "done" | "skipped"; detail?: string; found?: number };

function Icon({ status }: { status: Step["status"] }) {
  if (status === "running") {
    return (
      <span className="relative mt-1 flex h-3 w-3 shrink-0" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-600 opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex h-3 w-3 rounded-full bg-red-600" />
      </span>
    );
  }
  if (status === "skipped") {
    return (
      <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" className="mt-0.5 shrink-0 text-zinc-600" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 8h8" />
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" className="mt-0.5 shrink-0 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 8.5l3 3 7-7" />
    </svg>
  );
}

// The steps a scan took: live while it runs, and kept with the report afterwards.
export function ScanSteps({ steps, live = false }: { steps: Step[]; live?: boolean }) {
  return (
    <ol className="space-y-2.5" aria-live={live ? "polite" : undefined}>
      {steps.map((s, i) => (
        <li key={i} className="flex gap-3 text-sm">
          <Icon status={s.status} />
          <div className="min-w-0">
            <span className={s.status === "running" ? "text-zinc-100" : s.status === "skipped" ? "text-zinc-500" : "text-zinc-300"}>
              {s.label}
            </span>
            {s.detail && (
              <span className={`ml-2 ${s.found ? "text-red-500" : "text-zinc-500"}`}>
                {s.detail}
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
