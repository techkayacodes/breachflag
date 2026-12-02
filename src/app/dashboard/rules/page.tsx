import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RULE_NOTE, RuleChange } from "@/components/rule-change";
import { decodeResults } from "@/coverage";
import { appPath } from "@/lib/dashboard-data";
import { affects, splitUpcoming, type DatedUpdate } from "@/lib/regulations/gate";
import { allRuleChanges } from "@/lib/regulations/load";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Rule changes | BreachFlag" };

export default function RulesPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading rule changes…</p>}>
      <Rules />
    </Suspense>
  );
}

type ScanLite = { target: string; summary: { results?: Record<string, string> } | null };

async function Rules() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [items, { data: scans }] = await Promise.all([
    allRuleChanges(supabase),
    supabase
      .from("scans")
      .select("target, summary")
      .eq("status", "done")
      .eq("target_type", "repo")
      .order("created_at", { ascending: false })
      .limit(200)
      .returns<ScanLite[]>(),
  ]);

  // Each app's latest finished scan decides which checks apply to it.
  const latest = new Map<string, Record<string, string>>();
  for (const s of scans ?? []) {
    if (!latest.has(s.target) && s.summary?.results) latest.set(s.target, decodeResults(s.summary.results));
  }

  const { upcoming, latest: past } = splitUpcoming(items);

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Rule changes</h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
        Law, regulator and app store changes for people building software, newest first. Each one says
        whether it touches your software, based on your latest scan of each app.
      </p>

      {items.length === 0 ? (
        <p className="mt-10 text-sm text-zinc-500">Nothing yet. New changes appear here as they&rsquo;re published.</p>
      ) : (
        <>
          <Group title="Coming up" empty="Nothing scheduled right now." items={upcoming} latest={latest} />
          <Group title="Latest" empty="No other changes yet." items={past} latest={latest} />
        </>
      )}
      <p className="mt-8 text-xs text-zinc-500">{RULE_NOTE}</p>
    </div>
  );
}

function Group({ title, empty, items, latest }: { title: string; empty: string; items: DatedUpdate[]; latest: Map<string, Record<string, string>> }) {
  return (
    <section className="mt-10">
      <h2 className="text-lg font-semibold">{title}</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-sm text-zinc-500">{empty}</p>
      ) : (
        <div className="mt-4 grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {items.map((item) => {
            const hits = [...latest.entries()].filter(([, r]) => affects(item.areas, r)).map(([app]) => app);
            return (
              <RuleChange key={item.slug} item={item}>
                <div className="mt-4 rounded-lg border border-zinc-800 px-3 py-2 text-sm">
                  {latest.size === 0 ? (
                    <span className="text-zinc-500">Scan an app to see if this affects it.</span>
                  ) : hits.length ? (
                    <span>
                      <span className="font-medium text-red-400">Affects your software: </span>
                      {hits.map((app, i) => (
                        <span key={app}>
                          {i > 0 && ", "}
                          <Link href={appPath(app)} className="underline underline-offset-2 hover:text-white">
                            {app.split("/")[1]}
                          </Link>
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="text-zinc-400">Doesn&rsquo;t affect your software</span>
                  )}
                </div>
              </RuleChange>
            );
          })}
        </div>
      )}
    </section>
  );
}
