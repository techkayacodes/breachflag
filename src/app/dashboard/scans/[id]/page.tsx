import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Scan report | BreachFlag" };

type Severity = "high" | "med" | "low";

type Scan = {
  id: string;
  target: string;
  status: "queued" | "running" | "done" | "failed";
  commit_sha: string | null;
  created_at: string;
  finished_at: string | null;
  summary: {
    counts?: Record<Severity, number>;
    vendors?: string[];
    filesScanned?: number;
    branch?: string;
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
  evidence: { file: string | null; line: number | null; excerpt: string | null } | null;
};

const SEVERITY: Record<Severity, { label: string; className: string }> = {
  high: { label: "High", className: "text-red-500" },
  med: { label: "Medium", className: "text-zinc-200" },
  low: { label: "Low", className: "text-zinc-400" },
};
const ORDER: Record<Severity, number> = { high: 0, med: 1, low: 2 };

export default function ScanPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-5 py-12 sm:px-8">
      <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
        Back to dashboard
      </Link>
      <Suspense fallback={<p className="mt-8 text-sm text-zinc-500">Loading report…</p>}>
        <Report params={params} />
      </Suspense>
    </main>
  );
}

async function Report({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Row level security means people can only load their own scans.
  const { data: scan } = await supabase
    .from("scans")
    .select("id, target, status, commit_sha, created_at, finished_at, summary")
    .eq("id", id)
    .maybeSingle<Scan>();
  if (!scan) notFound();

  if (scan.status === "queued" || scan.status === "running") {
    return (
      <section className="mt-8" aria-live="polite">
        <AutoRefresh />
        <h1 className="text-2xl font-semibold tracking-tight">{scan.target}</h1>
        <p className="mt-4 text-zinc-400">
          {scan.status === "queued" ? "Waiting to start…" : "Scanning your code…"} This
          usually takes under a minute. The page updates on its own.
        </p>
      </section>
    );
  }

  if (scan.status === "failed") {
    return (
      <section className="mt-8">
        <h1 className="text-2xl font-semibold tracking-tight">{scan.target}</h1>
        <p role="alert" className="mt-4 rounded-lg bg-red-950 p-4 text-red-100">
          {scan.summary?.error ?? "The scan didn't finish. Please try again."}
        </p>
      </section>
    );
  }

  const { data: findings } = await supabase
    .from("findings")
    .select("id, check_id, severity, title, detail, fix, evidence")
    .eq("scan_id", scan.id)
    .returns<Finding[]>();
  const sorted = (findings ?? []).sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  const counts = scan.summary?.counts ?? { high: 0, med: 0, low: 0 };

  return (
    <section className="mt-8">
      <h1 className="text-2xl font-semibold tracking-tight">{scan.target}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        {scan.summary?.branch ?? "default branch"}
        {scan.commit_sha ? ` at ${scan.commit_sha.slice(0, 7)}` : ""}
        {scan.finished_at
          ? `, scanned ${new Date(scan.finished_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`
          : ""}
      </p>

      <dl className="mt-8 grid grid-cols-3 gap-4 border-y border-zinc-800 py-5">
        {(["high", "med", "low"] as const).map((s) => (
          <div key={s}>
            <dt className="text-sm text-zinc-500">{SEVERITY[s].label}</dt>
            <dd className={`text-3xl font-semibold ${SEVERITY[s].className}`}>{counts[s] ?? 0}</dd>
          </div>
        ))}
      </dl>

      {scan.summary?.vendors && scan.summary.vendors.length > 0 && (
        <p className="mt-6 text-sm text-zinc-400">
          Services found in your code: {scan.summary.vendors.join(", ")}
        </p>
      )}

      {sorted.length === 0 ? (
        <p className="mt-8 text-zinc-300">
          No issues found by the checks we ran. This doesn&apos;t mean your app is
          compliant: more checks, including your live site, are on the way.
        </p>
      ) : (
        <ol className="mt-8 space-y-4">
          {sorted.map((f) => (
            <li key={f.id} className="rounded-lg border border-zinc-800 p-5">
              <p className="text-sm">
                <span className={`font-semibold ${SEVERITY[f.severity].className}`}>
                  {SEVERITY[f.severity].label}
                </span>
                <span className="px-2 text-zinc-600" aria-hidden="true">/</span>
                <span className="text-zinc-500">Issue found</span>
              </p>
              <h2 className="mt-1 text-lg font-semibold">{f.title}</h2>
              {f.evidence?.file && (
                <p className="mt-1 break-all text-sm text-zinc-500">
                  {f.evidence.file}
                  {f.evidence.line ? `, line ${f.evidence.line}` : ""}
                </p>
              )}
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
            </li>
          ))}
        </ol>
      )}

      <p className="mt-10 text-sm text-zinc-500">
        BreachFlag runs automated checks. It is not legal advice, and a clean
        result does not mean your app is compliant.
      </p>
    </section>
  );
}
