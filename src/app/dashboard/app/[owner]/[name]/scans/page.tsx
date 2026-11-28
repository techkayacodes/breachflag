import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/auto-refresh";
import { appScans, timeAgo } from "@/lib/dashboard-data";
import { loadApp, type AppParams } from "../load";
import { PageHeader, ScanButton } from "../ui";

export const metadata: Metadata = { title: "Scans | BreachFlag" };

const TRIGGER: Record<string, string> = {
  manual: "You started it",
  push: "After a code change",
  daily: "Daily check",
};

export default function ScansPage({ params }: { params: AppParams }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading scans…</p>}>
      <Scans params={params} />
    </Suspense>
  );
}

async function Scans({ params }: { params: AppParams }) {
  const { supabase, app, repo } = await loadApp(params);
  const scans = await appScans(supabase, repo, 50);
  const busy = scans.some((s) => s.status === "queued" || s.status === "running");

  return (
    <section>
      {busy && <AutoRefresh every={4000} />}
      <PageHeader title="Scans" sub={`Every scan of ${repo.split("/")[1]}, newest first`}>
        {!busy && <ScanButton repo={repo} installationId={app.installationId} label="Scan now" />}
      </PageHeader>

      {scans.length === 0 ? (
        <p className="mt-8 rounded-xl p-6 text-zinc-300 glass">No scans yet.</p>
      ) : (
        <ul className="mt-8 divide-y divide-zinc-900 rounded-xl glass">
          {scans.map((s) => {
            const c = s.summary?.counts;
            const total = c ? c.high + c.med + c.low : 0;
            const changes = s.summary?.changes;
            return (
              <li key={s.id}>
                <Link href={`/dashboard/scans/${s.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 hover:bg-zinc-950">
                  <span className="w-40 shrink-0 text-sm text-zinc-200">
                    {new Date(s.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    <span className="block text-xs text-zinc-500">{TRIGGER[s.summary?.trigger ?? "manual"] ?? "You started it"}</span>
                  </span>
                  <span className="min-w-0 flex-1 text-sm">
                    {s.status === "done" ? (
                      <>
                        <span className="text-zinc-100">
                          {total} issue{total === 1 ? "" : "s"}
                        </span>
                        {c?.high ? <span className="ml-2 text-red-500">{c.high} high</span> : null}
                        {changes?.new?.length ? <span className="ml-3 rounded-full bg-red-950 px-2 py-0.5 text-xs text-red-200">{changes.new.length} new</span> : null}
                        {changes?.resolved?.length ? (
                          <span className="ml-2 rounded-full bg-green-950 px-2 py-0.5 text-xs text-green-200">{changes.resolved.length} fixed</span>
                        ) : null}
                      </>
                    ) : s.status === "failed" ? (
                      <span className="text-red-400">Didn&apos;t finish</span>
                    ) : (
                      <span className="text-zinc-300">{s.status === "queued" ? "Waiting to start…" : "Scanning…"}</span>
                    )}
                  </span>
                  <span className="text-xs text-zinc-500">{s.finished_at ? timeAgo(s.finished_at) : ""}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
