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

  const [issues, { data: site }, { count: channels }, { count: tokens }, plan] = await Promise.all([
    latestIssues(supabase, repo, latest),
    supabase.from("sites").select("url, verified_at").eq("repo", repo).maybeSingle(),
    supabase.from("notification_channels").select("id", { count: "exact", head: true }),
    supabase.from("api_tokens").select("id", { count: "exact", head: true }),
    activeEntitlement(supabase, user.id, repo, test),
  ]);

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

      <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-zinc-800 px-3 py-1 text-xs text-zinc-400">
        <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${watched ? "bg-green-500" : "bg-zinc-600"}`} />
        {watched ? "Watched: checked daily and on every code change" : "Only scanned when you ask"}
        {!watched && (
          <Link href={`/dashboard/buy?repo=${encodeURIComponent(repo)}`} className="text-zinc-200 underline decoration-red-600 underline-offset-2">
            Turn on Monitoring
          </Link>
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

        </>
      )}
    </section>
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
