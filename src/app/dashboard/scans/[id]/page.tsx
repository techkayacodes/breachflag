import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { areaOf, areaOrder } from "@/lib/areas";
import { notApplicable, step1Complete, type Answers } from "@/lib/questions";
import { toConfirm } from "@/lib/checklist";
import { ConfirmList } from "./confirm-list";
import { FixPanel } from "./fix-panel";
import { FIXABLE_IDS } from "@/fixer";
import { createClient } from "@/lib/supabase/server";
import { startScan, toggleResolved } from "../../actions";

export const metadata: Metadata = { title: "Scan report | BreachFlag" };

type Severity = "high" | "med" | "low";

type Scan = {
  id: string;
  target: string;
  status: "queued" | "running" | "done" | "failed";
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
    questions?: boolean;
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

const BUTTON =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

type ScanSearchParams = Promise<{ answered?: string }>;

export default function ScanPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: ScanSearchParams;
}) {
  return (
    <div className="max-w-3xl">
      <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
        Back to your apps
      </Link>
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
      <button type="submit" className={`${BUTTON} border border-zinc-700 text-zinc-200 hover:bg-zinc-900`}>
        {label}
      </button>
    </form>
  );
}

async function Report({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: ScanSearchParams }) {
  const { id } = await params;
  const { answered: justAnswered } = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Row level security means people can only load their own scans.
  const { data: scan } = await supabase
    .from("scans")
    .select("id, target, status, installation_id, commit_sha, created_at, finished_at, summary")
    .eq("id", id)
    .maybeSingle<Scan>();
  if (!scan) notFound();

  const name = scan.target.split("/")[1] ?? scan.target;

  if (scan.status === "queued" || scan.status === "running") {
    return (
      <section className="mt-8" aria-live="polite">
        <AutoRefresh />
        <h1 className="text-3xl font-semibold tracking-tight">{name}</h1>
        <div className="mt-8 flex items-center gap-3">
          <span className="relative flex h-3 w-3" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-600 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-red-600" />
          </span>
          <p className="text-zinc-200">
            {scan.status === "queued" ? "Waiting to start…" : "Reading your code…"}
          </p>
        </div>
        <p className="mt-3 text-zinc-500">
          This usually takes under a minute. You can leave this page; the
          report will be on your dashboard when it&apos;s ready.
        </p>
      </section>
    );
  }

  if (scan.status === "failed") {
    return (
      <section className="mt-8">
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

  const [{ data: findings }, { data: saved }, { data: fixJob }] = await Promise.all([
    supabase
      .from("findings")
      .select("id, check_id, severity, title, detail, fix, evidence, resolved_at, source")
      .eq("scan_id", scan.id)
      .returns<Finding[]>(),
    supabase.from("app_answers").select("answers, confirmations").eq("repo", scan.target).maybeSingle(),
    supabase
      .from("fix_jobs")
      .select("status, pr_url, summary")
      .eq("scan_id", scan.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const answers = (saved?.answers as Answers) ?? {};
  const confirmations = (saved?.confirmations as Record<string, string>) ?? {};
  const checklist = toConfirm(answers, { mobile: scan.summary?.mobile });
  const hidden = notApplicable(answers);
  const all = (findings ?? []).filter((f) => !hidden.has(f.check_id));
  const fixed = all.filter((f) => f.resolved_at).length;
  const open = all.filter((f) => !f.resolved_at);
  const openCounts = { high: 0, med: 0, low: 0 } as Record<Severity, number>;
  for (const f of open) openCounts[f.severity]++;

  // Group by area; areas with the most serious open issues come first.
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
    <section className="mt-8">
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

      {all.length > 0 && (
        <FixPanel
          scanId={scan.id}
          installationId={scan.installation_id}
          fixable={open.filter((f) => FIXABLE_IDS.includes(f.check_id)).length}
          job={fixJob}
        />
      )}

      {justAnswered && (
        <p role="status" className="mt-6 rounded-lg bg-green-950 p-3 text-sm text-green-100">
          Thanks. Your answers are saved and this report has been updated.
        </p>
      )}

      {!step1Complete(answers) && (
        <div className="mt-6 rounded-xl border border-zinc-700 p-5">
          <p className="font-medium">Answer a few questions about your app</p>
          <p className="mt-1 text-sm text-zinc-400">
            About 2 minutes. It adds checks no scan can see, like data agreements and
            breach plans, and hides rules that don&apos;t apply to you.
          </p>
          <Link
            href={`/dashboard/questions?repo=${encodeURIComponent(scan.target)}`}
            className={`${BUTTON} mt-4 inline-block bg-white text-zinc-900 hover:bg-zinc-200`}
          >
            Start
          </Link>
        </div>
      )}

      <ScopeNote
        scan={scan}
        answered={step1Complete(answers)}
        hiddenCount={(findings ?? []).length - all.length}
        toConfirm={checklist.length}
      />

      {all.length === 0 ? (
        <p className="mt-10 text-zinc-300">
          No issues found by the checks we ran. That&apos;s a good sign, but it
          doesn&apos;t mean your app is compliant.
        </p>
      ) : (
        sortedGroups.map(([area, list]) => (
          <section key={area} className="mt-12">
            <h2 className="text-lg font-semibold">
              {area}
              <span className="ml-2 text-sm font-normal text-zinc-500">
                {list.filter((f) => !f.resolved_at).length} open
              </span>
            </h2>
            <ol className="mt-4 space-y-4">
              {list.map((f) => (
                <FindingCard key={f.id} finding={f} scanId={scan.id} />
              ))}
            </ol>
          </section>
        ))
      )}

      <ConfirmList items={checklist} confirmations={confirmations} repo={scan.target} scanId={scan.id} />

      <p className="mt-14 border-t border-zinc-800 pt-6 text-sm text-zinc-500">
        BreachFlag runs automated checks. It is not legal advice, and a clean
        result does not mean your app is compliant. For full assurance, speak
        to a solicitor.
      </p>
    </section>
  );
}

function ScopeNote({
  scan,
  answered,
  hiddenCount,
  toConfirm,
}: {
  scan: Scan;
  answered: boolean;
  hiddenCount: number;
  toConfirm: number;
}) {
  const live = scan.summary?.live;
  const vendors = scan.summary?.vendors ?? [];
  const host = live?.url ? new URL(live.url).host : null;
  return (
    <div className="mt-6 space-y-2 text-sm text-zinc-400">
      <p>
        {live?.pages
          ? `We ran ${scan.summary?.checksRun ?? "our"} checks on your code (${scan.summary?.filesScanned ?? 0} files) and your live site, ${host} (${live.pages.length} page${live.pages.length === 1 ? "" : "s"}).`
          : `We ran ${scan.summary?.checksRun ?? "our"} checks on your code (${scan.summary?.filesScanned ?? 0} files).`}{" "}
        {answered ? (
          <>
            Your answers about the app are included
            {hiddenCount > 0
              ? hiddenCount === 1
                ? ", and 1 issue that doesn't apply to you is hidden"
                : `, and ${hiddenCount} issues that don't apply to you are hidden`
              : ""}
            .{" "}
            <Link
              href={`/dashboard/questions?repo=${encodeURIComponent(scan.target)}`}
              className="text-zinc-200 underline decoration-red-600 underline-offset-4 hover:text-white"
            >
              Edit answers
            </Link>
            .
          </>
        ) : (
          "Answer a few questions to complete the picture."
        )}
        {toConfirm > 0
          ? ` Below the issues is a checklist of ${toConfirm} things only you can confirm, covering the rest of our 323-point baseline.`
          : ""}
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
    <li className={`rounded-xl border border-zinc-800 p-5 ${done ? "opacity-50" : ""}`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm">
            <span className={`font-semibold ${SEVERITY[f.severity].className}`}>{SEVERITY[f.severity].label}</span>
            <span className="px-2 text-zinc-600" aria-hidden="true">/</span>
            <span className="text-zinc-500">
              {done ? "Marked as fixed" : f.source === "questions" ? "From your answers" : f.source === "live" ? "Found on your live site" : "Issue found"}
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
          <button
            type="submit"
            className={`${BUTTON} ${done ? "text-zinc-400 hover:text-white" : "border border-zinc-700 text-zinc-200 hover:bg-zinc-900"}`}
          >
            {done ? "Undo" : "Mark as fixed"}
          </button>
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
