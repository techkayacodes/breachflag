import { ReadOnlyNote } from "@/components/read-only-note";
import { SubmitButton } from "@/components/submit-button";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { billingOn } from "@/lib/billing-mode";
import { isFreeAccount } from "@/lib/billing";
import { inCustomerView } from "@/lib/customer-view";
import { listInstallationRepos, type Repo } from "@/lib/github/app";
import { createClient } from "@/lib/supabase/server";
import { appPath } from "@/lib/dashboard-data";
import { startScan } from "./actions";

export const metadata: Metadata = { title: "Your apps | BreachFlag" };

type DashboardSearchParams = Promise<{ github?: string; scan?: string; sort?: string }>;

type InstallationRow = { id: number; account_login: string; suspended_at: string | null };

type SiteRow = { repo: string; url: string; verified_at: string | null };
type PlanRow = { repo: string; plan: string; paid_until: string; status: string };

type ScanRow = {
  id: string;
  target: string;
  status: "queued" | "running" | "done" | "failed";
  created_at: string;
  finished_at: string | null;
  summary: { counts?: { high: number; med: number; low: number }; newIssues?: number; trigger?: string } | null;
};

const MESSAGES: Record<string, { tone: "good" | "bad"; text: string }> = {
  connected: { tone: "good", text: "GitHub connected. Pick an app below to scan it." },
  updated: { tone: "good", text: "Repository access updated." },
  expired: { tone: "bad", text: "That connection took too long or was started elsewhere. Please connect GitHub again." },
  mismatch: { tone: "bad", text: "BreachFlag was installed on a different GitHub account from the one you signed in with. Sign in with that account, or install it on yours." },
  organisation: { tone: "bad", text: "Organisation accounts aren't supported yet. Please install BreachFlag on your personal GitHub account." },
  taken: { tone: "bad", text: "That GitHub account is already connected to another BreachFlag login." },
  error: { tone: "bad", text: "Something went wrong connecting GitHub. Please try again." },
  scanerror: { tone: "bad", text: "We couldn't start that scan. Check the repository is still shared with BreachFlag and try again." },
};

const BUILDER_GUIDES = [
  {
    name: "Lovable",
    text: "Open your project, click the GitHub button and connect. Lovable creates the repository for you and keeps it in sync. Free on all plans.",
    href: "https://docs.lovable.dev/integrations/github",
  },
  {
    name: "Base44",
    text: "GitHub sync is available on the Builder plan and above. Connect it from your app's settings, then come back here.",
    href: "https://docs.base44.com/developers/app-code/local-development/github",
  },
  {
    name: "Bolt",
    text: "Connect GitHub from the integrations menu and push your project to a new repository.",
    href: "https://support.bolt.new/integrations/git",
  },
  {
    name: "Cursor, VS Code and others",
    text: "If your code is already on GitHub, you're ready.",
    href: null,
  },
];

const BUTTON =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

export default function DashboardPage({ searchParams }: { searchParams: DashboardSearchParams }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading your apps…</p>}>
      <Apps searchParams={searchParams} />
    </Suspense>
  );
}

function timeAgo(iso: string): string {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-GB", { dateStyle: "medium" });
}

async function Apps({ searchParams }: { searchParams: DashboardSearchParams }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { github, scan, sort } = await searchParams;
  const message = github ? MESSAGES[github] : scan === "error" ? MESSAGES.scanerror : undefined;

  const test = await inCustomerView(user);
  const exempt = !test && (!billingOn() || isFreeAccount(user));
  const [{ data: installations }, { data: scans }, { data: sites }, { data: plans }] = await Promise.all([
    supabase
      .from("github_installations")
      .select("id, account_login, suspended_at")
      .order("created_at")
      .returns<InstallationRow[]>(),
    supabase
      .from("scans")
      .select("id, target, status, created_at, finished_at, summary")
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<ScanRow[]>(),
    supabase.from("sites").select("repo, url, verified_at").returns<SiteRow[]>(),
    supabase
      .from("entitlements")
      .select("repo, plan, paid_until, status")
      .eq("livemode", !test)
      .gt("paid_until", new Date().toISOString())
      .returns<PlanRow[]>(),
  ]);
  const connected = (installations ?? []).filter((i) => !i.suspended_at);

  return (
    <>
      {message && (
        <p
          role={message.tone === "bad" ? "alert" : "status"}
          className={`mb-8 rounded-lg p-3 text-sm ${
            message.tone === "good" ? "bg-green-950 text-green-100" : "bg-red-950 text-red-100"
          }`}
        >
          {message.text}
        </p>
      )}
      {connected.length === 0 ? (
        <ConnectGitHub />
      ) : (
        connected.map((installation) => (
          <Suspense key={installation.id} fallback={<p className="text-sm text-zinc-500">Loading your apps…</p>}>
            <AppList
              installation={installation}
              scans={scans ?? []}
              sites={sites ?? []}
              plans={plans ?? []}
              exempt={exempt}
              sort={sort === "name" || sort === "scanned" ? sort : "issues"}
            />
          </Suspense>
        ))
      )}
    </>
  );
}

function ConnectGitHub() {
  return (
    <section>
      <h1 className="text-2xl font-semibold tracking-tight">Connect your code</h1>
      <p className="mt-2 max-w-xl text-zinc-400">
        Choose the repository your app lives in. BreachFlag only asks for read
        access, and you can remove it at any time from GitHub.
      </p>
      {/* A plain link, not next/link: this route redirects to GitHub. */}
      <a
        href="/dashboard/connect"
        className="mt-6 inline-block rounded-lg bg-white px-4 py-2.5 font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      >
        Connect GitHub
      </a>
      <ReadOnlyNote className="mt-4" />

      <h2 className="mt-14 text-lg font-semibold tracking-tight">Your code isn&apos;t on GitHub yet?</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {BUILDER_GUIDES.map((guide) => (
          <li key={guide.name} className="rounded-lg p-4 glass">
            <p className="font-medium">{guide.name}</p>
            <p className="mt-1 text-sm text-zinc-400">{guide.text}</p>
            {guide.href && (
              <a
                href={guide.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-sm text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white"
              >
                {guide.name} guide
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

async function AppList({
  installation,
  scans,
  sites,
  plans,
  exempt,
  sort,
}: {
  installation: InstallationRow;
  scans: ScanRow[];
  sites: SiteRow[];
  plans: PlanRow[];
  exempt: boolean;
  sort: "issues" | "name" | "scanned";
}) {
  let repos: Repo[] | null = null;
  try {
    repos = await listInstallationRepos(installation.id);
  } catch {
    repos = null;
  }
  const manageUrl = `https://github.com/settings/installations/${installation.id}`;

  const latest = new Map<string, ScanRow>();
  for (const s of scans) if (!latest.has(s.target)) latest.set(s.target, s);
  const anyRunning = (repos ?? []).some((r) => {
    const s = latest.get(r.full_name);
    return s && (s.status === "queued" || s.status === "running");
  });

  return (
    <section>
      {anyRunning && <AutoRefresh every={4000} />}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Your apps</h1>
          <p className="mt-1 text-sm text-zinc-500">From GitHub account {installation.account_login}</p>
        </div>
        <a
          href={manageUrl}
          className="text-sm text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white"
        >
          Add or remove apps
        </a>
      </div>

      {repos === null ? (
        <p role="alert" className="mt-6 text-sm text-red-400">
          We couldn&apos;t load your repositories from GitHub. Please refresh in a minute.
        </p>
      ) : repos.length === 0 ? (
        <div className="mt-6 rounded-lg p-6 glass">
          <p className="text-zinc-300">No repositories shared with BreachFlag yet.</p>
          <a
            href={manageUrl}
            className={`${BUTTON} mt-4 inline-block bg-white text-zinc-900 hover:bg-zinc-200`}
          >
            Choose repositories on GitHub
          </a>
        </div>
      ) : (
        <>
        {repos.length > 1 && (
          <AppTable
            repos={repos}
            scans={scans}
            sort={sort}
            watched={(full) => exempt || plans.some((p) => p.repo === full && p.plan === "monthly" && p.status !== "canceled")}
          />
        )}
        <ul className={`mt-6 grid gap-4 md:grid-cols-2 2xl:grid-cols-3 ${repos.length > 1 ? "lg:hidden" : ""}`}>
          {repos.map((repo) => (
            <AppCard
              key={repo.id}
              repo={repo}
              installationId={installation.id}
              scan={latest.get(repo.full_name)}
              site={sites.find((x) => x.repo === repo.full_name)}
              plan={plans.filter((p) => p.repo === repo.full_name && p.status !== "canceled").sort((a, b) => (a.plan === "monthly" ? 0 : 1) - (b.plan === "monthly" ? 0 : 1))[0]}
              exempt={exempt}
            />
          ))}
        </ul>
        </>
      )}
    </section>
  );
}

const countsOf = (s?: ScanRow) => (s?.status === "done" ? s.summary?.counts : undefined);
const totalOf = (c?: { high: number; med: number; low: number }) => (c ? c.high + c.med + c.low : 0);

/** Issues found across an app's recent scans, as a small line. */
function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return <span className="text-xs text-zinc-600">Not enough scans</span>;
  const max = Math.max(1, ...values);
  const w = 72;
  const h = 20;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - (v / max) * (h - 2) - 1}`).join(" ");
  const last = values[values.length - 1];
  const prev = values[values.length - 2];
  return (
    <span className="flex items-center gap-2">
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
        <polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" className="text-zinc-500" />
      </svg>
      <span className={`text-xs ${last > prev ? "text-red-500" : "text-zinc-500"}`}>{last > prev ? "up" : last < prev ? "down" : "same"}</span>
    </span>
  );
}

/** Every app in one sortable table, for people with more than one (wide screens). */
function AppTable({
  repos,
  scans,
  sort,
  watched,
}: {
  repos: Repo[];
  scans: ScanRow[];
  sort: "issues" | "name" | "scanned";
  watched: (fullName: string) => boolean;
}) {
  const rows = repos.map((r) => {
    const mine = scans.filter((s) => s.target === r.full_name);
    const latest = mine[0];
    const lastDone = mine.find((s) => s.status === "done");
    const trend = mine.filter((s) => s.status === "done").slice(0, 8).reverse().map((s) => totalOf(s.summary?.counts));
    return { repo: r, latest, lastDone, counts: countsOf(lastDone), trend, watched: watched(r.full_name) };
  });
  rows.sort((a, b) =>
    sort === "name"
      ? a.repo.full_name.split("/")[1].localeCompare(b.repo.full_name.split("/")[1])
      : sort === "scanned"
        ? (b.lastDone?.finished_at ?? "").localeCompare(a.lastDone?.finished_at ?? "")
        : (b.counts?.high ?? -1) - (a.counts?.high ?? -1) || totalOf(b.counts) - totalOf(a.counts),
  );
  const head = (id: "issues" | "name" | "scanned", label: string, align = "text-left") => (
    <th scope="col" className={`px-4 py-2.5 font-normal ${align}`}>
      <Link
        href={id === "issues" ? "/dashboard" : `/dashboard?sort=${id}`}
        aria-current={sort === id ? "true" : undefined}
        className={sort === id ? "text-white" : "hover:text-white"}
      >
        {label}
        {sort === id && <span aria-hidden="true"> ↓</span>}
      </Link>
    </th>
  );
  return (
    <div className="mt-6 hidden overflow-hidden rounded-xl glass lg:block">
      <table className="w-full text-sm">
        <thead className="border-b border-zinc-900 text-xs text-zinc-500">
          <tr>
            {head("name", "App")}
            <th scope="col" className="px-4 py-2.5 text-left font-normal">Monitoring</th>
            {head("issues", "High", "text-right")}
            <th scope="col" className="px-4 py-2.5 text-right font-normal">Medium</th>
            <th scope="col" className="px-4 py-2.5 text-right font-normal">Low</th>
            <th scope="col" className="px-4 py-2.5 text-left font-normal">Trend</th>
            {head("scanned", "Last scan")}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-900">
          {rows.map(({ repo, latest, lastDone, counts, trend, watched: on }) => {
            const busy = latest && (latest.status === "queued" || latest.status === "running");
            return (
              <tr key={repo.id} className="hover:bg-white/[0.02]">
                <td className="px-4 py-3">
                  <Link href={appPath(repo.full_name)} className="font-medium text-zinc-100 underline-offset-4 hover:underline decoration-red-600">
                    {repo.full_name.split("/")[1]}
                  </Link>
                  <span className="ml-2 text-xs text-zinc-500">{repo.full_name.split("/")[0]}</span>
                </td>
                <td className="px-4 py-3">
                  {on ? (
                    <span className="flex items-center gap-1.5 text-xs text-red-500">
                      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-red-600" />
                      On
                    </span>
                  ) : (
                    <Link href={`/dashboard/buy?repo=${encodeURIComponent(repo.full_name)}`} className="text-xs text-zinc-400 underline underline-offset-4 hover:text-white">
                      Off
                    </Link>
                  )}
                </td>
                <td className={`px-4 py-3 text-right tabular-nums ${counts?.high ? "font-semibold text-red-500" : "text-zinc-500"}`}>{counts ? counts.high : "–"}</td>
                <td className="px-4 py-3 text-right tabular-nums text-zinc-200">{counts ? counts.med : "–"}</td>
                <td className="px-4 py-3 text-right tabular-nums text-zinc-400">{counts ? counts.low : "–"}</td>
                <td className="px-4 py-3">
                  <Sparkline values={trend} />
                </td>
                <td className="px-4 py-3 text-zinc-400">
                  {busy ? (
                    <Link href={`/dashboard/scans/${latest.id}`} className="text-zinc-200 underline underline-offset-4">
                      Scanning now
                    </Link>
                  ) : lastDone?.finished_at ? (
                    timeAgo(lastDone.finished_at)
                  ) : (
                    "Not scanned yet"
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function AppCard({
  repo,
  installationId,
  scan,
  site,
  plan,
  exempt,
}: {
  repo: Repo;
  installationId: number;
  scan?: ScanRow;
  site?: SiteRow;
  plan?: PlanRow;
  exempt: boolean;
}) {
  const [owner, name] = repo.full_name.split("/");
  const busy = scan && (scan.status === "queued" || scan.status === "running");
  const counts = scan?.status === "done" ? scan.summary?.counts : undefined;
  const total = counts ? counts.high + counts.med + counts.low : 0;

  return (
    <li className="flex flex-col rounded-xl p-5 glass">
      <div className="min-w-0">
        <Link href={appPath(repo.full_name)} className="block truncate text-lg font-semibold hover:underline decoration-red-600 underline-offset-4">
          {name}
        </Link>
        <p className="truncate text-sm text-zinc-500">
          {owner}
          {repo.private ? ", private" : ", public"}
          {exempt
            ? ", watched daily"
            : plan
            ? plan.plan === "monthly"
              ? ", watched daily"
              : `, pass until ${new Date(plan.paid_until).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
            : ""}
        </p>
      </div>

      <div className="mt-5 flex-1">
        {!scan ? (
          <p className="text-sm text-zinc-400">Not scanned yet.</p>
        ) : busy ? (
          <p className="text-sm text-zinc-300" aria-live="polite">
            {scan.status === "queued" ? "Waiting to start…" : "Scanning…"}
          </p>
        ) : scan.status === "failed" ? (
          <p className="text-sm text-red-400">Last scan didn&apos;t finish.</p>
        ) : counts ? (
          <>
            <p className="text-sm text-zinc-300">
              {total === 0 ? "No issues found by our checks" : `${total} issue${total === 1 ? "" : "s"} found`}
              {scan.summary?.newIssues ? (
                <span className="ml-2 rounded-full bg-red-950 px-2 py-0.5 text-xs text-red-200">
                  {scan.summary.newIssues} new since last scan
                </span>
              ) : null}
            </p>
            <dl className="mt-2 flex gap-5 text-sm">
              <div className="flex items-baseline gap-1.5">
                <dt className="text-zinc-500">High</dt>
                <dd className={counts.high ? "font-semibold text-red-500" : "text-zinc-400"}>{counts.high}</dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-zinc-500">Medium</dt>
                <dd className="font-semibold text-zinc-200">{counts.med}</dd>
              </div>
              <div className="flex items-baseline gap-1.5">
                <dt className="text-zinc-500">Low</dt>
                <dd className="text-zinc-400">{counts.low}</dd>
              </div>
            </dl>
          </>
        ) : null}
        {scan?.finished_at && !busy && (
          <p className="mt-2 text-xs text-zinc-500">
            Scanned {timeAgo(scan.finished_at)}
            {scan.summary?.trigger === "push" ? " after your latest code change" : ""}
          </p>
        )}
        <p className="mt-3 text-xs">
          <span className="text-zinc-500">Live site: </span>
          <Link
            href={`/dashboard/site?repo=${encodeURIComponent(repo.full_name)}`}
            className="text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white"
          >
            {!site ? "Add to check cookies, security and more" : site.verified_at ? new URL(site.url).host : `${new URL(site.url).host} (not verified yet)`}
          </Link>
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        {scan && (scan.status === "done" || busy) && (
          <Link
            href={busy ? `/dashboard/scans/${scan.id}` : appPath(repo.full_name)}
            className={`${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`}
          >
            {busy ? "View progress" : "Open"}
          </Link>
        )}
        {!busy && (
          <form action={startScan}>
            <input type="hidden" name="installation_id" value={installationId} />
            <input type="hidden" name="repo" value={repo.full_name} />
            <SubmitButton
              pending="Starting scan…"
              className={
                scan?.status === "done"
                  ? `${BUTTON} border border-zinc-700 text-zinc-200 hover:bg-zinc-900`
                  : `${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`
              }
            >
              {scan ? "Scan again" : "Scan now"}
            </SubmitButton>
          </form>
        )}
      </div>
    </li>
  );
}
