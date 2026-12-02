import type { Metadata } from "next";
import { SubmitButton } from "@/components/submit-button";
import Link from "next/link";
import { Suspense } from "react";
import { dismissIssue, restoreIssue, toggleResolved } from "@/app/dashboard/actions";
import { FixPanel } from "@/app/dashboard/scans/[id]/fix-panel";
import { CopyButton } from "@/components/copy-button";
import { AREAS, areaOf } from "@/lib/areas";
import { pillarOf, PILLARS } from "@/lib/catalog";
import { appPath, appScans, latestIssues, SEVERITY_ORDER, timeAgo, type Issue, type Severity } from "@/lib/dashboard-data";
import { DISMISS_REASONS } from "@/lib/dismiss-reasons";
import { buildFixPrompt } from "@/lib/fix-prompt";
import { loadApp, type AppParams } from "../load";
import { PageHeader, ScanButton, SEVERITY } from "../ui";

export const metadata: Metadata = { title: "Issues | BreachFlag" };

type Search = Promise<{ status?: string; severity?: string; q?: string; area?: string; pillar?: string; group?: string }>;

const STATUSES = [
  { id: "open", label: "Open" },
  { id: "fixed", label: "Marked fixed" },
  { id: "dismissed", label: "Not relevant" },
] as const;
type Status = (typeof STATUSES)[number]["id"];

const SOURCE: Record<string, string> = {
  code: "In your code",
  live: "On your live site",
  lookup: "In public records",
  ai: "Found by AI review",
  connection: "In your connected services",
};

export default function IssuesPage({ params, searchParams }: { params: AppParams; searchParams: Search }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading issues…</p>}>
      <Issues params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const statusOf = (i: Issue): Status => (i.dismissed ? "dismissed" : i.resolved_at ? "fixed" : "open");

async function Issues({ params, searchParams }: { params: AppParams; searchParams: Search }) {
  const { supabase, app, repo } = await loadApp(params);
  const q = await searchParams;
  const status: Status = STATUSES.some((s) => s.id === q.status) ? (q.status as Status) : "open";
  const severity = (["high", "med", "low"] as const).find((s) => s === q.severity);
  const search = (q.q ?? "").trim().slice(0, 100);
  const area = AREAS.find((a) => a.prefix === q.area)?.prefix;
  const pillar = PILLARS.find((p) => p.id === q.pillar)?.id;
  const byFile = q.group === "file";

  const scans = await appScans(supabase, repo, 10);
  const latest = scans.find((s) => s.status === "done");
  const issues = await latestIssues(supabase, repo, latest);
  const counts = Object.fromEntries(STATUSES.map((s) => [s.id, issues.filter((i) => statusOf(i) === s.id).length])) as Record<Status, number>;
  const needle = search.toLowerCase();
  const matches = (i: Issue) =>
    (!area || i.check_id.startsWith(`${area}-`)) &&
    (!pillar || pillarOf(i.check_id) === pillar) &&
    (!needle || [i.title, i.detail, i.fix, i.check_id, i.evidence?.file].some((x) => x?.toLowerCase().includes(needle)));
  const shown = issues
    .filter((i) => statusOf(i) === status && (!severity || i.severity === severity) && matches(i))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.title.localeCompare(b.title));
  const open = issues.filter((i) => statusOf(i) === "open");
  // The fix prompt covers exactly what's on screen, so filters double as "fix just these".
  const openShown = shown.filter((i) => statusOf(i) === "open");
  const filtered = Boolean(severity || search || area || pillar);
  const base = appPath(repo, "issues");
  const keep = { q: search, area, pillar, group: byFile ? "file" : undefined };
  const link = (s: Status, sev?: Severity) => {
    const params = new URLSearchParams({ status: s });
    if (sev) params.set("severity", sev);
    for (const [k, v] of Object.entries(keep)) if (v) params.set(k, v);
    return `${base}?${params}`;
  };
  const groups = byFile
    ? [...shown.reduce((m, i) => m.set(i.evidence?.file || "Not tied to one file", [...(m.get(i.evidence?.file || "Not tied to one file") ?? []), i]), new Map<string, Issue[]>())]
    : [["", shown] as [string, Issue[]]];

  return (
    <section>
      <PageHeader
        title="Issues"
        sub={latest?.finished_at ? `From the latest scan of ${repo.split("/")[1]}, ${timeAgo(latest.finished_at)}` : repo}
      >
        <ScanButton repo={repo} installationId={app.installationId} label={latest ? "Scan again" : "Scan now"} primary={!latest} />
      </PageHeader>

      {!latest ? (
        <p className="mt-8 rounded-xl p-6 text-zinc-300 glass">No finished scans yet. Run a scan to see this app&apos;s issues.</p>
      ) : (
        <>
          <nav aria-label="Filter issues" className="mt-8 flex flex-wrap items-center gap-2">
            {STATUSES.map((s) => (
              <Link
                key={s.id}
                href={link(s.id, severity)}
                aria-current={status === s.id ? "page" : undefined}
                className={`rounded-full px-3 py-1 text-sm ${status === s.id ? "bg-white text-zinc-900" : "border border-zinc-800 text-zinc-300 hover:border-zinc-600"}`}
              >
                {s.label} <span className={status === s.id ? "text-zinc-500" : "text-zinc-500"}>{counts[s.id]}</span>
              </Link>
            ))}
            <span className="mx-1 h-5 w-px bg-zinc-800" aria-hidden="true" />
            {(["high", "med", "low"] as const).map((s) => (
              <Link
                key={s}
                href={severity === s ? link(status) : link(status, s)}
                aria-current={severity === s ? "true" : undefined}
                className={`rounded-full px-3 py-1 text-sm ${severity === s ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"}`}
              >
                {SEVERITY[s].label}
              </Link>
            ))}
          </nav>

          <form method="get" action={base} className="mt-4 flex flex-wrap items-end gap-3 text-sm">
            <input type="hidden" name="status" value={status} />
            {severity && <input type="hidden" name="severity" value={severity} />}
            <label className="flex min-w-[14rem] flex-1 flex-col gap-1 text-xs text-zinc-500">
              Search
              <input
                type="search"
                name="q"
                defaultValue={search}
                placeholder="Title, file or check ID"
                className="rounded-lg px-3 py-1.5 text-sm text-zinc-100 glass-inset focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              Type
              <select name="pillar" defaultValue={pillar ?? ""} className="rounded-lg border border-zinc-800 bg-black px-2 py-1.5 text-sm text-zinc-200">
                <option value="">Compliance and security</option>
                {PILLARS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-zinc-500">
              Area
              <select name="area" defaultValue={area ?? ""} className="rounded-lg border border-zinc-800 bg-black px-2 py-1.5 text-sm text-zinc-200">
                <option value="">All areas</option>
                {AREAS.map((a) => (
                  <option key={a.prefix} value={a.prefix}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 py-1.5 text-sm text-zinc-300">
              <input type="checkbox" name="group" value="file" defaultChecked={byFile} className="accent-red-600" />
              Group by file
            </label>
            <button type="submit" className="rounded-lg px-3 py-1.5 text-sm glass-button focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
              Apply
            </button>
            {(search || area || pillar || byFile) && (
              <Link href={`${base}?status=${status}`} className="py-1.5 text-sm text-zinc-400 underline underline-offset-4 hover:text-white">
                Clear
              </Link>
            )}
          </form>

          {status === "open" && openShown.length > 0 && (
            <FixPanel
              count={openShown.length}
              prompt={buildFixPrompt({ repo, branch: latest.summary?.branch, siteUrl: latest.summary?.live?.url, findings: openShown })}
              scanAgain={<ScanButton repo={repo} installationId={app.installationId} label="Scan again" />}
            />
          )}
          {status === "open" && filtered && openShown.length > 0 && openShown.length < open.length && (
            <p className="mt-2 text-xs text-zinc-500">The prompt covers the {openShown.length} issues shown, not all {open.length}.</p>
          )}

          {shown.length === 0 ? (
            <p className="mt-8 text-sm text-zinc-400">
              {filtered
                ? "Nothing matches these filters."
                : status === "open"
                  ? "No open issues here."
                  : status === "fixed"
                    ? "Nothing marked as fixed yet."
                    : "Nothing marked as not relevant."}
            </p>
          ) : (
            groups.map(([file, list]) => (
              <div key={file || "all"} className="mt-6">
                {byFile && (
                  <h2 className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-mono text-zinc-200">{file}</span>
                    <span className="shrink-0 text-xs text-zinc-500">{list.length}</span>
                  </h2>
                )}
                <ul className="space-y-3">
                  {list.map((i) => (
                    <IssueCard key={i.id} issue={i} repo={repo} scanId={latest.id} branch={latest.summary?.branch} />
                  ))}
                </ul>
              </div>
            ))
          )}
        </>
      )}
    </section>
  );
}

function IssueCard({ issue: i, repo, scanId, branch }: { issue: Issue; repo: string; scanId: string; branch?: string }) {
  const file = i.evidence?.file ?? "";
  const status = statusOf(i);
  return (
    <li id={i.id} className="scroll-mt-24 rounded-xl glass">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-600">
          <span className={`mt-0.5 w-14 shrink-0 text-xs font-medium ${SEVERITY[i.severity].className}`}>{SEVERITY[i.severity].label}</span>
          <span className="min-w-0 flex-1">
            <span className={`block text-sm ${status === "open" ? "text-zinc-100" : "text-zinc-400"}`}>{i.title}</span>
            <span className="mt-0.5 block truncate text-xs text-zinc-500">
              {areaOf(i.check_id)} · {SOURCE[i.source ?? "code"] ?? "In your code"}
              {file ? ` · ${file}${i.evidence?.line ? `:${i.evidence.line}` : ""}` : ""}
              {i.dismissed?.reason ? ` · ${i.dismissed.reason}` : ""}
            </span>
          </span>
          <span aria-hidden="true" className="text-zinc-500 transition-transform group-open:rotate-180">
            ⌄
          </span>
        </summary>
        <div className="space-y-3 border-t border-zinc-900 px-4 py-4 text-sm sm:pl-[5.25rem]">
          {i.detail && <p className="text-zinc-300">{i.detail}</p>}
          {i.evidence?.excerpt && <pre className="overflow-x-auto rounded-lg bg-black p-3 text-xs text-zinc-300">{i.evidence.excerpt}</pre>}
          {i.fix && (
            <p>
              <span className="font-medium text-zinc-100">How to fix: </span>
              <span className="text-zinc-300">{i.fix}</span>
            </p>
          )}
          <p className="text-xs text-zinc-600">Check {i.check_id}</p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            {status === "open" && (
              <CopyButton
                text={buildFixPrompt({ repo, branch, findings: [i] })}
                label="Copy fix prompt"
                className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-900"
              />
            )}
            {status !== "dismissed" && (
              <form action={toggleResolved}>
                <input type="hidden" name="finding_id" value={i.id} />
                <input type="hidden" name="scan_id" value={scanId} />
                <input type="hidden" name="resolved" value={i.resolved_at ? "0" : "1"} />
                <SubmitButton pending="Saving…" className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-900">
                  {i.resolved_at ? "Mark as open" : "Mark as fixed"}
                </SubmitButton>
              </form>
            )}
            {status === "dismissed" ? (
              <form action={restoreIssue}>
                <input type="hidden" name="repo" value={repo} />
                <input type="hidden" name="check_id" value={i.check_id} />
                <input type="hidden" name="file" value={file} />
                <SubmitButton pending="Restoring…" className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-900">
                  Bring it back
                </SubmitButton>
              </form>
            ) : (
              <form action={dismissIssue} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="repo" value={repo} />
                <input type="hidden" name="check_id" value={i.check_id} />
                <input type="hidden" name="file" value={file} />
                <label className="sr-only" htmlFor={`reason-${i.id}`}>
                  Why it&apos;s not relevant
                </label>
                <select
                  id={`reason-${i.id}`}
                  name="reason"
                  defaultValue=""
                  className="rounded-lg border border-zinc-800 bg-black px-2 py-1.5 text-sm text-zinc-300"
                >
                  <option value="">Why? (optional)</option>
                  {DISMISS_REASONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
                <SubmitButton pending="Hiding…" className="rounded-lg px-3 py-1.5 text-sm text-zinc-400 hover:text-white">
                  Not relevant
                </SubmitButton>
              </form>
            )}
          </div>
        </div>
      </details>
    </li>
  );
}
