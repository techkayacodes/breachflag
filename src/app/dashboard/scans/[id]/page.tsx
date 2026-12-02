import type { Metadata } from "next";
import { SubmitButton } from "@/components/submit-button";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { areaOf, areaOrder } from "@/lib/areas";
import { AllChecks } from "./all-checks";
import { ScanSteps, type Step } from "./scan-steps";
import { decodeResults, tallyPillar, type AppProfile } from "@/coverage";
import { PILLARS, pillarOf, toCatalogId, type Pillar } from "@/lib/catalog";
import { FixPanel } from "./fix-panel";
import { buildFixPrompt } from "@/lib/fix-prompt";
import { createClient } from "@/lib/supabase/server";
import { appPath } from "@/lib/dashboard-data";
import { startScan, toggleResolved } from "../../actions";

export const metadata: Metadata = { title: "Scan report | BreachFlag" };

type Severity = "high" | "med" | "low";

type Scan = {
  id: string;
  target: string;
  status: "queued" | "running" | "done" | "failed";
  progress?: Step[] | null;
  installation_id: number | null;
  commit_sha: string | null;
  created_at: string;
  finished_at: string | null;
  summary: {
    counts?: Record<Severity, number>;
    vendors?: string[];
    filesScanned?: number;
    checksRun?: number;
    branch?: string;
    live?: { url?: string; pages?: string[]; note?: string } | null;
    results?: Record<string, string>;
    trigger?: string;
    changes?: { new: Change[]; resolved: Change[]; worse: Change[] } | null;
    profile?: AppProfile;
    mobile?: boolean;
    error?: string;
  } | null;
};

type Finding = {
  id: string;
  check_id: string;
  severity: Severity;
  title: string;
  detail: string | null;
  fix: string | null;
  resolved_at: string | null;
  source: string | null;
  evidence: { file: string | null; line: number | null; excerpt: string | null } | null;
};

const SEVERITY: Record<Severity, { label: string; className: string }> = {
  high: { label: "High", className: "text-red-500" },
  med: { label: "Medium", className: "text-zinc-200" },
  low: { label: "Low", className: "text-zinc-400" },
};
const ORDER: Record<Severity, number> = { high: 0, med: 1, low: 2 };
const SOURCE_LABEL: Record<string, string> = {
  code: "Issue found in your code",
  live: "Found on your live site",
  lookup: "Found in public records",
  ai: "Found by AI review",
  evidence: "No evidence found",
  connection: "Found in your connected services",
};

const BUTTON =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

type ScanSearchParams = Promise<Record<string, string | undefined>>;

export default function ScanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: ScanSearchParams;
}) {
  return (
    <div>
      <Suspense fallback={<p className="mt-8 text-sm text-zinc-500">Loading report…</p>}>
        <Report params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function ScanAgain({ scan, label = "Scan again" }: { scan: Scan; label?: string }) {
  if (!scan.installation_id) return null;
  return (
    <form action={startScan}>
      <input type="hidden" name="installation_id" value={scan.installation_id} />
      <input type="hidden" name="repo" value={scan.target} />
      <SubmitButton pending="Starting scan…" className={`${BUTTON} border border-zinc-700 text-zinc-200 hover:bg-zinc-900`}>
        {label}
      </SubmitButton>
    </form>
  );
}

async function Report({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: ScanSearchParams }) {
  const { id } = await params;
  await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Row level security means people can only load their own scans.
  const { data: scan } = await supabase
    .from("scans")
    .select("*") // includes progress once migration 0010 has run
    .eq("id", id)
    .maybeSingle<Scan>();
  if (!scan) notFound();

  const name = scan.target.split("/")[1] ?? scan.target;
  const back = (
    <Link href={appPath(scan.target)} className="mb-6 inline-block text-sm text-zinc-400 hover:text-white">
      Back to {name}
    </Link>
  );

  if (scan.status === "queued" || scan.status === "running") {
    return (
      <section aria-live="polite">
        {back}
        <AutoRefresh />
        <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
        <div className="mt-8 rounded-xl p-5 glass">
          <p className="font-medium">{scan.status === "queued" ? "Waiting to start" : "Scanning"}</p>
          <div className="mt-4">
            <ScanSteps
              live
              steps={
                scan.progress?.length
                  ? scan.progress
                  : [{ label: scan.status === "queued" ? "Waiting for a free scanner" : "Starting", status: "running" }]
              }
            />
          </div>
        </div>
        <p className="mt-4 text-sm text-zinc-500">
          A full scan usually takes one to four minutes. You can leave this page;
          the report will be on your dashboard when it&apos;s ready.
        </p>
      </section>
    );
  }

  if (scan.status === "failed") {
    return (
      <section>
        {back}
        <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
        <p role="alert" className="mt-6 rounded-lg bg-red-950 p-4 text-red-100">
          {scan.summary?.error ?? "The scan didn't finish. Please try again."}
        </p>
        <div className="mt-6">
          <ScanAgain scan={scan} label="Try again" />
        </div>
      </section>
    );
  }

  const { data: findings } = await supabase
      .from("findings")
      .select("id, check_id, severity, title, detail, fix, evidence, resolved_at, source")
      .eq("scan_id", scan.id)
      .returns<Finding[]>();
  const all = findings ?? [];
  const results = decodeResults(scan.summary?.results);
  const fixed = all.filter((f) => f.resolved_at).length;
  const open = all.filter((f) => !f.resolved_at);
  const openCounts = { high: 0, med: 0, low: 0 } as Record<Severity, number>;
  for (const f of open) if (f.source !== "evidence") openCounts[f.severity]++;

  // Group by area; areas with the most serious open issues come first.
  // Older scans stored security findings under SEC-xx IDs.
  for (const f of all) f.check_id = toCatalogId(f.check_id);
  const groups = new Map<string, Finding[]>();
  for (const f of all) {
    const area = areaOf(f.check_id);
    groups.set(area, [...(groups.get(area) ?? []), f]);
  }
  const worst = (list: Finding[]) =>
    Math.min(...list.map((f) => (f.resolved_at ? 3 : ORDER[f.severity])));
  const sortedGroups = [...groups.entries()]
    .map(([area, list]) => [
      area,
      list.sort(
        (a, b) =>
          Number(Boolean(a.resolved_at)) - Number(Boolean(b.resolved_at)) ||
          ORDER[a.severity] - ORDER[b.severity],
      ),
    ] as const)
    .sort((a, b) => worst(a[1]) - worst(b[1]) || areaOrder(a[0]) - areaOrder(b[0]));

  const scannedAt = scan.finished_at
    ? new Date(scan.finished_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
    : null;

  return (
    <section>
      {back}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {scan.target}, {scan.summary?.branch ?? "default branch"}
            {scan.commit_sha ? ` at ${scan.commit_sha.slice(0, 7)}` : ""}
            {scannedAt ? `. Scanned ${scannedAt}` : ""}
          </p>
        </div>
        <ScanAgain scan={scan} />
      </div>

      <div className="grid gap-x-10 xl:grid-cols-2 xl:items-start">
      <div className="min-w-0">
      <dl className="mt-8 grid grid-cols-3 gap-4 border-y border-zinc-800 py-5">
        {(["high", "med", "low"] as const).map((s) => (
          <div key={s}>
            <dt className="text-sm text-zinc-500">{SEVERITY[s].label}</dt>
            <dd className={`text-3xl font-semibold ${openCounts[s] ? SEVERITY[s].className : "text-zinc-600"}`}>
              {openCounts[s]}
            </dd>
          </div>
        ))}
      </dl>

      {all.length > 0 && (
        <div className="mt-6">
          <div className="flex justify-between text-sm">
            <span className="text-zinc-300">
              {fixed} of {all.length} marked as fixed
            </span>
            <span className="text-zinc-500">{Math.round((fixed / all.length) * 100)}%</span>
          </div>
          <div
            className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-800"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={all.length}
            aria-valuenow={fixed}
            aria-label="Issues marked as fixed"
          >
            <div className="h-full rounded-full bg-zinc-200" style={{ width: `${(fixed / all.length) * 100}%` }} />
          </div>
        </div>
      )}

      </div>

      {open.length > 0 && (
        <div className="min-w-0 xl:mt-2">
        <FixPanel
          count={open.length}
          prompt={buildFixPrompt({
            repo: scan.target,
            branch: scan.summary?.branch,
            siteUrl: scan.summary?.live?.url,
            findings: open,
          })}
          scanAgain={<ScanAgain scan={scan} />}
        />
        </div>
      )}
      </div>

      <ScopeNote scan={scan} />

      {scan.summary?.changes && <Changes changes={scan.summary.changes} trigger={scan.summary.trigger} />}

      {scan.progress && scan.progress.length > 0 && (
        <details className="mt-4 rounded-xl glass">
          <summary className="cursor-pointer px-5 py-3 text-sm text-zinc-300 hover:bg-zinc-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-600">
            What this scan did ({scan.progress.length} steps)
          </summary>
          <div className="px-5 pb-5 pt-1">
            <ScanSteps steps={scan.progress} />
          </div>
        </details>
      )}

      {PILLARS.map((pillar) => {
        const pillarGroups = sortedGroups.filter(([, list]) => pillarOf(list[0].check_id) === pillar.id);
        const openHere = pillarGroups.reduce((n, [, list]) => n + list.filter((f) => !f.resolved_at).length, 0);
        return (
          <section key={pillar.id} className="mt-14 border-t border-zinc-800 pt-8" aria-labelledby={`pillar-${pillar.id}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id={`pillar-${pillar.id}`} className="text-2xl font-semibold tracking-tight">
                {pillar.name}
              </h2>
              <span className="text-sm text-zinc-500">
                {pillar.count} checks, {openHere} open
              </span>
            </div>
            <p className="mt-1 text-sm text-zinc-400">{pillar.blurb}</p>
            {Object.keys(results).length > 0 && <Coverage pillar={pillar.id} counts={tallyPillar(results, pillar.id)} />}
            {pillarGroups.length === 0 ? (
              <p className="mt-6 text-zinc-300">No {pillar.name.toLowerCase()} issues found by the checks we ran.</p>
            ) : (
              pillarGroups.map(([area, list]) => (
                <section key={area} className="mt-10">
                  <h3 className="text-lg font-semibold">
                    {area}
                    <span className="ml-2 text-sm font-normal text-zinc-500">
                      {list.filter((f) => !f.resolved_at).length} open
                    </span>
                  </h3>
                  <ol className="mt-4 grid gap-4 xl:grid-cols-2">
                    {list.map((f) => (
                      <FindingCard key={f.id} finding={f} scanId={scan.id} />
                    ))}
                  </ol>
                </section>
              ))
            )}
          </section>
        );
      })}

      {Object.keys(results).length > 0 && (
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-xl p-5 glass">
          <div className="max-w-lg">
            <p className="font-medium">Get answers instead of &quot;No evidence found&quot;</p>
            <p className="mt-1 text-sm text-zinc-400">
              Optionally connect Supabase or Stripe with a read-only key, so we can check settings that aren&apos;t in your
              code, like backups, leaked-password protection and tax.
            </p>
          </div>
          <Link
            href={`/dashboard/connections?repo=${encodeURIComponent(scan.target)}`}
            className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button"
          >
            Read-only connections
          </Link>
        </div>
      )}

      {Object.keys(results).length > 0 && scan.summary?.profile && (
        <AllChecks results={results} profile={scan.summary.profile} />
      )}

      <p className="mt-14 border-t border-zinc-800 pt-6 text-sm text-zinc-500">
        BreachFlag runs automated checks. It is not legal advice, and a clean
        result does not mean your app is compliant. For full assurance, speak
        to a solicitor.
      </p>
    </section>
  );
}

function ScopeNote({ scan }: { scan: Scan }) {
  const live = scan.summary?.live;
  const vendors = scan.summary?.vendors ?? [];
  const host = live?.url ? new URL(live.url).host : null;
  return (
    <div className="mt-6 space-y-2 text-sm text-zinc-400">
      <p>
        {live?.pages
          ? `We ran ${scan.summary?.checksRun ?? "our"} checks on your code (${scan.summary?.filesScanned ?? 0} files) and your live site, ${host} (${live.pages.length} page${live.pages.length === 1 ? "" : "s"}).`
          : `We ran ${scan.summary?.checksRun ?? "our"} checks on your code (${scan.summary?.filesScanned ?? 0} files).`}
        {vendors.length > 0 ? ` Services found in your code: ${vendors.join(", ")}.` : ""}
      </p>
      {live?.note && <p className="rounded-lg bg-zinc-900 p-3 text-zinc-300">{live.note}</p>}
      {!live && (
        <p>
          <Link
            href={`/dashboard/site?repo=${encodeURIComponent(scan.target)}`}
            className="text-zinc-200 underline decoration-red-600 underline-offset-4 hover:text-white"
          >
            Add your live site
          </Link>{" "}
          to check which cookies and trackers really load, your cookie banner, security settings and accessibility.
        </p>
      )}
    </div>
  );
}

function FindingCard({ finding: f, scanId }: { finding: Finding; scanId: string }) {
  const done = Boolean(f.resolved_at);
  return (
    <li className={`min-w-0 rounded-xl border border-zinc-800 p-5 [overflow-wrap:anywhere] ${done ? "opacity-50" : ""}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm">
            <span className={`font-semibold ${SEVERITY[f.severity].className}`}>{SEVERITY[f.severity].label}</span>
            <span className="px-2 text-zinc-600" aria-hidden="true">/</span>
            <span className="text-zinc-500">
              {done ? "Marked as fixed" : SOURCE_LABEL[f.source ?? "code"] ?? "Issue found"}
            </span>
          </p>
          <h3 className={`mt-1 text-lg font-semibold ${done ? "line-through decoration-zinc-500" : ""}`}>
            {f.title}
          </h3>
          {f.evidence?.file && (
            <p className="mt-1 break-all text-sm text-zinc-500">
              {f.evidence.file}
              {f.evidence.line ? `, line ${f.evidence.line}` : ""}
            </p>
          )}
        </div>
        <form action={toggleResolved} className="shrink-0">
          <input type="hidden" name="finding_id" value={f.id} />
          <input type="hidden" name="scan_id" value={scanId} />
          <input type="hidden" name="resolved" value={done ? "0" : "1"} />
          <SubmitButton
            pending="Saving…"
            className={`${BUTTON} ${done ? "text-zinc-400 hover:text-white" : "border border-zinc-700 text-zinc-200 hover:bg-zinc-900"}`}
          >
            {done ? "Undo" : "Mark as fixed"}
          </SubmitButton>
        </form>
      </div>

      {!done && (
        <>
          {f.detail && <p className="mt-3 text-zinc-300">{f.detail}</p>}
          {f.evidence?.excerpt && (
            <p className="mt-3 overflow-x-auto rounded bg-zinc-900 px-3 py-2 font-mono text-sm text-zinc-300">
              {f.evidence.excerpt}
            </p>
          )}
          {f.fix && (
            <p className="mt-3 text-zinc-300">
              <span className="font-semibold text-white">How to fix: </span>
              {f.fix}
            </p>
          )}
        </>
      )}
    </li>
  );
}

function Coverage({ counts }: { counts: ReturnType<typeof tallyPillar>; pillar: Pillar }) {
  const rows: [string, number, string][] = [
    ["Issues found", counts.issue, "text-red-500"],
    ["No evidence found", counts.no_evidence, "text-zinc-200"],
    ["No issue found", counts.clear, "text-zinc-400"],
    ["Don't apply to your app", counts.na, "text-zinc-500"],
  ];
  if (counts.needs_site) rows.push(["Need your live site", counts.needs_site, "text-zinc-500"]);
  if (counts.pending) rows.push(["Not checked yet", counts.pending, "text-zinc-500"]);
  return (
    <div className="mt-5 rounded-xl p-5 glass">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        {rows.map(([label, n, cls]) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-zinc-400">{label}</dt>
            <dd className={`font-semibold tabular-nums ${cls}`}>{n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

type Change = { checkId: string; title: string; severity: Severity };

const TRIGGER: Record<string, string> = { push: "your latest code change", daily: "today's daily check", manual: "this scan" };

function Changes({ changes, trigger }: { changes: { new: Change[]; resolved: Change[]; worse: Change[] }; trigger?: string }) {
  const { new: fresh, resolved, worse } = changes;
  if (!fresh.length && !resolved.length && !worse.length) {
    return <p className="mt-4 text-sm text-zinc-400">No change since the last scan.</p>;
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
    <div className="glass mt-6 rounded-xl p-5">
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
