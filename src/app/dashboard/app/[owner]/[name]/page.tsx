import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Toast } from "@/components/toast";
import { activeEntitlement, billingOn, isFreeAccount } from "@/lib/billing";
import { inCustomerView } from "@/lib/customer-view";
import { appPath, appScans, latestIssues, SEVERITY_ORDER, timeAgo, type Issue, type ScanRow } from "@/lib/dashboard-data";
import { buildFixPrompt } from "@/lib/fix-prompt";
import { FixPanel } from "@/app/dashboard/scans/[id]/fix-panel";
import { Changes, type Change } from "@/app/dashboard/_parts/changes";
import { RuleChange } from "@/components/rule-change";
import { decodeResults } from "@/coverage";
import { affects, splitUpcoming } from "@/lib/regulations/gate";
import { allRuleChanges } from "@/lib/regulations/load";
import { loadApp, type AppParams } from "./load";
import { PageHeader, PRIMARY, ScanButton, SECONDARY, SEVERITY } from "./ui";

export const metadata: Metadata = { title: "Overview | BreachFlag" };

export default function OverviewPage({ params }: { params: AppParams }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <Overview params={params} />
    </Suspense>
  );
}

const total = (c?: Record<"high" | "med" | "low", number>) => (c ? c.high + c.med + c.low : 0);

async function Overview({ params }: { params: AppParams }) {
  const { supabase, user, app, repo } = await loadApp(params);
  const [owner, name] = repo.split("/");

  const test = await inCustomerView(user);
  const scans = await appScans(supabase, repo);
  const running = scans.find((s) => s.status === "queued" || s.status === "running");
  const done = scans.filter((s) => s.status === "done");
  const latest = done[0];

  const [issues, { data: site }, { count: channels }, { count: tokens }, plan, rules, { data: dismissedRows }] = await Promise.all([
    latestIssues(supabase, repo, latest),
    supabase.from("sites").select("url, verified_at").eq("repo", repo).maybeSingle(),
    supabase.from("notification_channels").select("id", { count: "exact", head: true }),
    supabase.from("api_tokens").select("id", { count: "exact", head: true }),
    activeEntitlement(supabase, user.id, repo, test),
    allRuleChanges(supabase),
    supabase.from("dismissed_issues").select("check_id, reason, created_at").eq("repo", repo).order("created_at", { ascending: false }).limit(10),
  ]);
  // Rule changes that touch this app, judged by which checks applied in its latest scan.
  const results = decodeResults(latest?.summary?.results);
  const relevant = splitUpcoming(rules.filter((r) => affects(r.areas, results)));
  const appRules = [...relevant.upcoming, ...relevant.latest].slice(0, 3);

  const open = issues.filter((i) => !i.resolved_at && !i.dismissed);
  const counts = { high: 0, med: 0, low: 0 };
  for (const i of open) counts[i.severity]++;
  const fixed = issues.filter((i) => i.resolved_at && !i.dismissed).length;
  const dismissed = issues.filter((i) => i.dismissed).length;
  const watched = (!test && (!billingOn() || isFreeAccount(user))) || plan?.plan === "monthly";
  const newSince = latest?.summary?.newIssues ?? latest?.summary?.changes?.new?.length ?? 0;

  return (
    <section>
      {running && <AutoRefresh every={4000} />}
      <Toast param="billing" messages={{ added: { text: "Added to Monitoring. It's on your bill at the extra-app price, and scans automatically from now on." } }} />
      <PageHeader
        title={name}
        sub={
          <>
            {owner}
            {app.repo.private ? ", private" : ", public"}
            {latest?.finished_at ? `. Last scanned ${timeAgo(latest.finished_at)}` : ""}
          </>
        }
      >
        {running ? (
          <Link href={`/dashboard/scans/${running.id}`} className={PRIMARY}>
            {running.status === "queued" ? "Starting…" : "Scanning: view progress"}
          </Link>
        ) : (
          <ScanButton repo={repo} installationId={app.installationId} label={latest ? "Scan again" : "Scan now"} primary={!latest} />
        )}
        {latest && (
          <Link href={`/dashboard/scans/${latest.id}`} className={latest && !running ? PRIMARY : SECONDARY}>
            Full report
          </Link>
        )}
      </PageHeader>

      {/* At a glance: am I OK? */}
      <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl px-4 py-3 text-sm glass">
        {latest ? (
          open.length ? (
            <span className="font-medium text-zinc-100">
              {counts.high > 0 && <span className="text-red-500">{counts.high} high</span>}
              {counts.high > 0 && open.length > counts.high && " and "}
              {open.length > counts.high && `${open.length - counts.high} other`} open issue{open.length === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="font-medium text-zinc-100">No open issues</span>
          )
        ) : (
          <span className="font-medium text-zinc-100">{running ? "First scan running" : "Not scanned yet"}</span>
        )}
        {latest?.finished_at && (
          <>
            <span aria-hidden="true" className="text-zinc-700">·</span>
            <span className="text-zinc-400">Scanned {timeAgo(latest.finished_at)}</span>
          </>
        )}
        <span aria-hidden="true" className="text-zinc-700">·</span>
        {watched ? (
          <span className="flex items-center gap-1.5 text-zinc-300">
            <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75 motion-reduce:hidden" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-600" />
            </span>
            Monitoring on: checked daily and on every code change
          </span>
        ) : (
          <span className="text-zinc-400">
            Only scanned when you ask.{" "}
            <Link href={`/dashboard/buy?repo=${encodeURIComponent(repo)}`} className="text-zinc-200 underline decoration-red-600 underline-offset-2">
              Turn on Monitoring
            </Link>
          </span>
        )}
      </p>

      {!latest ? (
        <div className="mt-8 rounded-xl p-6 glass">
          <p className="text-lg font-medium">{running ? "Your first scan is running." : "Not scanned yet."}</p>
          <p className="mt-1 text-sm text-zinc-400">
            A full scan checks your code, Git history{site ? ", live site" : ""} and more against every compliance and security check.
          </p>
        </div>
      ) : (
        <>
          <dl className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Open issues" value={open.length} tone={counts.high ? "bad" : open.length ? "warn" : "good"}>
              <span className="text-red-500">{counts.high} high</span> · {counts.med} medium · {counts.low} low
            </Stat>
            <Stat label="New since last scan" value={newSince} tone={newSince ? "bad" : "good"} />
            <Stat label="Marked fixed" value={fixed} tone="good" />
            <Stat label="Not relevant" value={dismissed} />
          </dl>

          {open.length > 0 && (
            <FixPanel
              count={open.length}
              prompt={buildFixPrompt({ repo, branch: latest.summary?.branch, siteUrl: latest.summary?.live?.url, findings: open })}
              scanAgain={running ? undefined : <ScanButton repo={repo} installationId={app.installationId} label="Scan again" />}
            />
          )}

          {latest.summary?.changes && (
            <Changes
              changes={latest.summary.changes as { new: Change[]; resolved: Change[]; worse: Change[] }}
              trigger={latest.summary.trigger}
              className="mt-8"
            />
          )}

          <Unanswered results={results} repo={repo} hasSite={Boolean(site)} />

          <Trend scans={done} />

          <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <TopIssues issues={open} repo={repo} />
            <Setup
              repo={repo}
              scanned={Boolean(latest)}
              site={site as { url: string; verified_at: string | null } | null}
              alerts={(channels ?? 0) > 0}
              agent={(tokens ?? 0) > 0}
              watched={watched}
            />
          </div>

          <div className="mt-10 grid gap-8 lg:grid-cols-2">
            <AppRules rules={appRules} total={relevant.upcoming.length + relevant.latest.length} />
            <Activity
              scans={scans}
              fixed={issues.filter((i) => i.resolved_at && !i.dismissed)}
              dismissed={(dismissedRows ?? []) as { check_id: string; reason: string | null; created_at: string }[]}
            />
          </div>
        </>
      )}
    </section>
  );
}

/** Up to three rule changes that touch this app, coming up first. */
function AppRules({ rules, total }: { rules: Awaited<ReturnType<typeof allRuleChanges>>; total: number }) {
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="text-lg font-semibold">Rule changes for this app</h2>
        <Link href="/dashboard/rules" className="text-sm text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white">
          All rule changes
        </Link>
      </div>
      {rules.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-400">None of the recent law or app store changes affect this app. We check every day.</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-zinc-500">
            {total} recent or upcoming change{total === 1 ? "" : "s"} touch{total === 1 ? "es" : ""} the checks that apply to this app.
          </p>
          <div className="mt-4 grid gap-3">
            {rules.map((r) => (
              <RuleChange key={r.slug} item={r} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

const TRIGGER_LABEL: Record<string, string> = { push: "after a code change", daily: "daily check", manual: "you asked" };

/** What happened to this app recently: scans, fixes and dismissals, newest first. */
function Activity({
  scans,
  fixed,
  dismissed,
}: {
  scans: ScanRow[];
  fixed: Issue[];
  dismissed: { check_id: string; reason: string | null; created_at: string }[];
}) {
  type Event = { at: string; text: React.ReactNode; href?: string };
  const events: Event[] = [
    ...scans
      .filter((s) => s.status === "done" || s.status === "failed")
      .map((s) => {
        const n = total(s.summary?.counts);
        const fresh = s.summary?.changes?.new?.length ?? 0;
        const gone = s.summary?.changes?.resolved?.length ?? 0;
        return {
          at: s.finished_at ?? s.created_at,
          href: `/dashboard/scans/${s.id}`,
          text:
            s.status === "failed" ? (
              <>Scan didn&rsquo;t finish ({TRIGGER_LABEL[s.summary?.trigger ?? "manual"] ?? "scan"})</>
            ) : (
              <>
                Scanned ({TRIGGER_LABEL[s.summary?.trigger ?? "manual"] ?? "scan"}): {n} issue{n === 1 ? "" : "s"}
                {fresh > 0 && <span className="text-red-500">, {fresh} new</span>}
                {gone > 0 && <span className="text-zinc-300">, {gone} fixed</span>}
              </>
            ),
        };
      }),
    ...fixed.map((i) => ({ at: i.resolved_at as string, text: <>Marked fixed: {i.title}</> })),
    ...dismissed.map((d) => ({ at: d.created_at, text: <>Marked not relevant: {d.check_id}{d.reason ? ` (${d.reason})` : ""}</> })),
  ]
    .filter((e) => e.at)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10);
  return (
    <div className="min-w-0">
      <h2 className="text-lg font-semibold">Activity</h2>
      {events.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-400">Nothing yet.</p>
      ) : (
        <ol className="mt-4 divide-y divide-zinc-900 rounded-xl glass">
          {events.map((e, i) => (
            <li key={`${e.at}-${i}`} className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
              {e.href ? (
                <Link href={e.href} className="min-w-0 text-zinc-200 hover:text-white">
                  {e.text}
                </Link>
              ) : (
                <span className="min-w-0 text-zinc-300">{e.text}</span>
              )}
              <span className="shrink-0 text-xs text-zinc-500">{timeAgo(e.at)}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Stat({ label, value, tone, children }: { label: string; value: number; tone?: "good" | "warn" | "bad"; children?: React.ReactNode }) {
  const colour = tone === "bad" ? "text-red-500" : tone === "warn" ? "text-zinc-100" : tone === "good" ? "text-zinc-100" : "text-zinc-400";
  return (
    <div className="rounded-xl p-4 glass">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`mt-1 text-3xl font-semibold tracking-tight ${colour}`}>{value}</dd>
      {children && <dd className="mt-1 text-xs text-zinc-400">{children}</dd>}
    </div>
  );
}

/** Issues found by each of the last scans, oldest on the left. */
function Trend({ scans }: { scans: ScanRow[] }) {
  const points = scans.slice(0, 12).reverse().map((s) => ({ id: s.id, n: total(s.summary?.counts), high: s.summary?.counts?.high ?? 0, at: s.finished_at ?? s.created_at }));
  if (points.length < 2) return null;
  const max = Math.max(1, ...points.map((p) => p.n));
  return (
    <div className="mt-8 rounded-xl p-5 glass">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-zinc-200">Issues found per scan</h2>
        <span className="text-xs text-zinc-500">Last {points.length} scans</span>
      </div>
      <ol className="mt-4 flex h-28 items-end gap-2" aria-label="Issues found per scan, oldest first">
        {points.map((p) => (
          <li key={p.id} className="flex h-full flex-1 flex-col justify-end">
            <Link
              href={`/dashboard/scans/${p.id}`}
              title={`${p.n} issues (${p.high} high), ${new Date(p.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`}
              className="group flex flex-col justify-end"
              style={{ height: `${Math.max(6, (p.n / max) * 100)}%` }}
            >
              <span className="sr-only">
                {p.n} issues, {p.high} high, {new Date(p.at).toLocaleDateString("en-GB")}
              </span>
              <span className="w-full rounded-t bg-zinc-700 group-hover:bg-zinc-500" style={{ height: `${p.n ? ((p.n - p.high) / p.n) * 100 : 100}%` }} />
              <span className="w-full bg-red-600" style={{ height: `${p.n ? (p.high / p.n) * 100 : 0}%` }} />
            </Link>
          </li>
        ))}
      </ol>
      <p className="mt-2 flex gap-4 text-xs text-zinc-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-red-600" /> High
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm bg-zinc-700" /> Medium and low
        </span>
      </p>
    </div>
  );
}

function TopIssues({ issues, repo }: { issues: Issue[]; repo: string }) {
  const top = [...issues].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]).slice(0, 5);
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Fix these first</h2>
        <Link href={appPath(repo, "issues")} className="text-sm text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white">
          All issues
        </Link>
      </div>
      {top.length === 0 ? (
        <p className="mt-4 text-sm text-zinc-400">Nothing open. Nice work.</p>
      ) : (
        <ul className="mt-4 divide-y divide-zinc-900 rounded-xl glass">
          {top.map((i) => (
            <li key={i.id} className="px-4 py-3">
              <Link href={`${appPath(repo, "issues")}#${i.id}`} className="flex items-baseline gap-3 hover:text-white">
                <span className={`w-14 shrink-0 text-xs font-medium ${SEVERITY[i.severity].className}`}>{SEVERITY[i.severity].label}</span>
                <span className="min-w-0">
                  <span className="block text-sm text-zinc-100">{i.title}</span>
                  {i.evidence?.file && (
                    <span className="block truncate text-xs text-zinc-500">
                      {i.evidence.file}
                      {i.evidence.line ? `:${i.evidence.line}` : ""}
                    </span>
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Setup({
  repo,
  scanned,
  site,
  alerts,
  agent,
  watched,
}: {
  repo: string;
  scanned: boolean;
  site: { url: string; verified_at: string | null } | null;
  alerts: boolean;
  agent: boolean;
  watched: boolean;
}) {
  const steps = [
    { done: true, label: "Connect GitHub" },
    { done: scanned, label: "Run your first full scan" },
    {
      done: Boolean(site?.verified_at),
      label: site ? "Verify your live site" : "Add your live site",
      href: `/dashboard/site?repo=${encodeURIComponent(repo)}`,
    },
    { done: alerts, label: "Turn on alerts", href: "/dashboard/settings#alerts" },
    { done: agent, label: "Connect your coding agent", href: "/dashboard/settings#agents" },
    ...(billingOn() ? [{ done: watched, label: "Keep it checked with Monitoring", href: `/dashboard/buy?repo=${encodeURIComponent(repo)}` }] : []),
  ];
  const left = steps.filter((s) => !s.done).length;
  return (
    <div>
      <h2 className="text-lg font-semibold">Get set up</h2>
      <p className="mt-1 text-sm text-zinc-500">{left ? `${steps.length - left} of ${steps.length} done` : "All done"}</p>
      <ul className="mt-4 space-y-1 rounded-xl p-2 glass">
        {steps.map((s) => (
          <li key={s.label}>
            {s.done || !s.href ? (
              <span className="flex items-center gap-3 px-3 py-2 text-sm text-zinc-500">
                <Tick done={s.done} />
                <span className={s.done ? "line-through decoration-zinc-700" : ""}>{s.label}</span>
              </span>
            ) : (
              <Link href={s.href} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-100 hover:bg-zinc-950">
                <Tick done={false} />
                {s.label}
                <span aria-hidden="true" className="ml-auto text-zinc-500">
                  →
                </span>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tick({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] ${done ? "border-green-600 bg-green-600/20 text-green-400" : "border-zinc-700"}`}
    >
      {done ? "✓" : ""}
    </span>
  );
}

/**
 * Checks that ended "No evidence found" or need the live site: what would turn
 * them into real answers. Hidden when there are none.
 */
function Unanswered({ results, repo, hasSite }: { results: ReturnType<typeof decodeResults>; repo: string; hasSite: boolean }) {
  const values = Object.values(results);
  const noEvidence = values.filter((r) => r === "no_evidence").length;
  const needsSite = values.filter((r) => r === "needs_site").length;
  if (!noEvidence && !needsSite) return null;
  return (
    <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl p-5 glass">
      <div className="max-w-2xl">
        <p className="font-medium">
          {noEvidence + needsSite} check{noEvidence + needsSite === 1 ? "" : "s"} couldn&rsquo;t be answered from your code alone
        </p>
        <p className="mt-1 text-sm text-zinc-400">
          {needsSite > 0 && !hasSite ? `Add your live site to answer ${needsSite} of them. ` : ""}
          {noEvidence > 0
            ? `${noEvidence} need settings that live outside your code, like backups, leaked-password protection or tax. A read-only Supabase or Stripe key answers many of them.`
            : ""}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {needsSite > 0 && !hasSite && (
          <Link href={`/dashboard/site?repo=${encodeURIComponent(repo)}`} className="rounded-lg px-3 py-1.5 text-sm glass-button">
            Add live site
          </Link>
        )}
        {noEvidence > 0 && (
          <Link href={`/dashboard/connections?repo=${encodeURIComponent(repo)}`} className="rounded-lg px-3 py-1.5 text-sm glass-button">
            Read-only connections
          </Link>
        )}
      </div>
    </div>
  );
}
