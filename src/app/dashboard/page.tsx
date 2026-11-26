import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { listInstallationRepos, type Repo } from "@/lib/github/app";
import { githubLogin } from "@/lib/github/identity";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import { startScan } from "./actions";
import Link from "next/link";

export const metadata: Metadata = { title: "Dashboard | BreachFlag" };

type DashboardSearchParams = Promise<{ github?: string; scan?: string }>;

type InstallationRow = {
  id: number;
  account_login: string;
  suspended_at: string | null;
};

type ScanRow = {
  id: string;
  target: string;
  status: string;
  created_at: string;
};

const GITHUB_MESSAGES: Record<string, { tone: "good" | "bad"; text: string }> = {
  connected: { tone: "good", text: "GitHub connected. Your repositories are listed below." },
  updated: { tone: "good", text: "Repository access updated." },
  expired: { tone: "bad", text: "That connection took too long or was started elsewhere. Please click Connect GitHub again." },
  mismatch: { tone: "bad", text: "BreachFlag was installed on a different GitHub account from the one you signed in with. Sign in with that account, or install it on yours." },
  organisation: { tone: "bad", text: "Organisation accounts aren't supported yet. Please install BreachFlag on your personal GitHub account." },
  taken: { tone: "bad", text: "That GitHub account is already connected to another BreachFlag login." },
  error: { tone: "bad", text: "Something went wrong connecting GitHub. Please try again." },
};

const STATUS_LABEL: Record<string, string> = {
  queued: "Waiting",
  running: "Scanning",
  done: "Report ready",
  failed: "Failed",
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
    text: "If your code is already on GitHub, you're ready. Just click Connect GitHub.",
    href: null,
  },
];

export default function DashboardPage({ searchParams }: { searchParams: DashboardSearchParams }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading your dashboard…</p>}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function DashboardContent({ searchParams }: { searchParams: DashboardSearchParams }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { github, scan } = await searchParams;
  const message = github
    ? GITHUB_MESSAGES[github]
    : scan === "error"
      ? { tone: "bad" as const, text: "We couldn't start that scan. Check the repository is still shared with BreachFlag and try again." }
      : undefined;

  const [{ data: installations }, { data: scans }] = await Promise.all([
    supabase
      .from("github_installations")
      .select("id, account_login, suspended_at")
      .order("created_at")
      .returns<InstallationRow[]>(),
    supabase
      .from("scans")
      .select("id, target, status, created_at")
      .order("created_at", { ascending: false })
      .returns<ScanRow[]>(),
  ]);

  const connected = (installations ?? []).filter((i) => !i.suspended_at);

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-tight">BreachFlag</p>
          <p className="text-sm text-zinc-500">{githubLogin(user) ?? user.email}</p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Sign out
          </button>
        </form>
      </header>

      {message && (
        <p
          role={message.tone === "bad" ? "alert" : "status"}
          className={`mt-6 rounded-lg p-3 text-sm ${
            message.tone === "good"
              ? "bg-green-50 text-green-900 dark:bg-green-950 dark:text-green-100"
              : "bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-100"
          }`}
        >
          {message.text}
        </p>
      )}

      {connected.length === 0 ? (
        <ConnectGitHub />
      ) : (
        connected.map((installation) => (
          <Suspense
            key={installation.id}
            fallback={<p className="mt-10 text-sm text-zinc-500">Loading repositories…</p>}
          >
            <RepoList installation={installation} />
          </Suspense>
        ))
      )}

      {scans && scans.length > 0 && (
        <section className="mt-12">
          <h2 className="text-lg font-semibold tracking-tight">Your scans</h2>
          <ul className="mt-4 divide-y divide-zinc-200 dark:divide-zinc-800">
            {scans.map((scan) => (
              <li key={scan.id}>
                <Link
                  href={`/dashboard/scans/${scan.id}`}
                  className="flex items-center justify-between gap-4 py-3 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                >
                  <span className="min-w-0 truncate">
                    {scan.target}
                    <span className="ml-2 text-sm text-zinc-500">
                      {new Date(scan.created_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                    </span>
                  </span>
                  <span className={`shrink-0 text-sm ${scan.status === "failed" ? "text-red-400" : "text-zinc-400"}`}>
                    {STATUS_LABEL[scan.status] ?? scan.status}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function ConnectGitHub() {
  return (
    <section className="mt-10">
      <h1 className="text-2xl font-semibold tracking-tight">Connect your code</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Choose which repositories BreachFlag can read. We only ask for read
        access, and you can remove it at any time from GitHub.
      </p>
      {/* A plain link, not next/link: this route redirects to GitHub. */}
      <a
        href="/dashboard/connect"
        className="mt-6 inline-block rounded-lg bg-zinc-900 px-4 py-2.5 font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
      >
        Connect GitHub
      </a>

      <h2 className="mt-12 text-lg font-semibold tracking-tight">
        Your code isn&apos;t on GitHub yet?
      </h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {BUILDER_GUIDES.map((guide) => (
          <li key={guide.name} className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
            <p className="font-medium">{guide.name}</p>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{guide.text}</p>
            {guide.href && (
              <a
                href={guide.href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-sm text-red-700 underline underline-offset-2 dark:text-red-400"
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

async function RepoList({ installation }: { installation: InstallationRow }) {
  let repos: Repo[] | null = null;
  try {
    repos = await listInstallationRepos(installation.id);
  } catch {
    repos = null;
  }
  const manageUrl = `https://github.com/settings/installations/${installation.id}`;

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Your repositories</h1>
        <a
          href={manageUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-red-700 underline underline-offset-2 dark:text-red-400"
        >
          Add or remove repositories
        </a>
      </div>
      <p className="mt-1 text-sm text-zinc-500">GitHub account: {installation.account_login}</p>

      {repos === null ? (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
          We couldn&apos;t load your repositories from GitHub. Please refresh in a minute.
        </p>
      ) : repos.length === 0 ? (
        <p className="mt-4 text-zinc-600 dark:text-zinc-400">
          No repositories shared yet. Use &ldquo;Add or remove repositories&rdquo; to pick one.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
          {repos.map((repo) => (
            <li key={repo.id} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-medium">{repo.full_name}</p>
                <p className="text-xs text-zinc-500">{repo.private ? "Private" : "Public"}</p>
              </div>
              <form action={startScan} className="shrink-0">
                <input type="hidden" name="installation_id" value={installation.id} />
                <input type="hidden" name="repo" value={repo.full_name} />
                <button
                  type="submit"
                  className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
                >
                  Scan
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
