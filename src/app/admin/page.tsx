import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { adminLogins, buildStats, type AppChecks, type CliLite, type ScanLite, type Stats } from "@/lib/admin-stats";
import { n, PublicStats, Tile } from "./public-stats";
import { billingOn, stripe } from "@/lib/billing";
import { githubLogin } from "@/lib/github/identity";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// BreachFlag's own numbers, for the owner only. The top screen is safe to
// share publicly (counts and percentages); business numbers sit in a closed
// section below.

export const metadata: Metadata = { title: "Stats | BreachFlag", robots: { index: false, follow: false } };

const DAY = 24 * 3600_000;

export default function AdminPage() {
  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      <Suspense fallback={<p className="text-sm text-zinc-500">Counting…</p>}>
        <Admin />
      </Suspense>
    </main>
  );
}

async function Admin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const login = githubLogin(user)?.toLowerCase();
  if (!login || !adminLogins().includes(login)) notFound();

  const db = createAdminClient();
  const now = new Date();
  const iso = (ms: number) => new Date(ms).toISOString();
  const [scans, cli, appChecks, appChecksWeek, appChecksLastWeek] = await Promise.all([
    db
      .from("scans")
      .select(
        "user_id, target, status, created_at, started_at, finished_at, trigger:summary->>trigger, counts:summary->counts, builders:summary->builders, resolved:summary->changes->resolved, ai_at:summary->ai->>at",
      )
      .order("created_at", { ascending: false })
      .limit(20000),
    db.from("cli_scans").select("created_at, version, high, med, low, check_ids, builders, agent, ci").order("created_at", { ascending: false }).limit(50000),
    db.rpc("admin_app_checks", { since: iso(0), until: iso(now.getTime() + DAY) }),
    db.rpc("admin_app_checks", { since: iso(now.getTime() - 7 * DAY), until: iso(now.getTime() + DAY) }),
    db.rpc("admin_app_checks", { since: iso(now.getTime() - 14 * DAY), until: iso(now.getTime() - 7 * DAY) }),
  ]);

  const stats = buildStats({
    now,
    scans: (scans.data ?? []).map((s) => {
      const counts = (s.counts ?? {}) as { high?: number; med?: number; low?: number };
      return {
        user_id: s.user_id as string,
        target: s.target as string,
        status: s.status as string,
        created_at: s.created_at as string,
        started_at: s.started_at as string | null,
        finished_at: s.finished_at as string | null,
        trigger: (s.trigger as string | null) ?? null,
        high: counts.high ?? 0,
        med: counts.med ?? 0,
        low: counts.low ?? 0,
        builders: Array.isArray(s.builders) ? (s.builders as string[]) : [],
        resolved: Array.isArray(s.resolved) ? s.resolved.length : 0,
        ai_at: (s.ai_at as string | null) ?? null,
      } satisfies ScanLite;
    }),
    cli: (cli.data ?? []) as CliLite[],
    appChecks: (appChecks.data ?? []) as AppChecks[],
    appChecksWeek: (appChecksWeek.data ?? []) as AppChecks[],
    appChecksLastWeek: (appChecksLastWeek.data ?? []) as AppChecks[],
  });

  return (
    <>
      <PublicStats stats={stats} />
      <details className="mt-10 rounded-xl border border-zinc-800 p-5 [&[open]_summary_span]:rotate-90">
        <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold">
          <span aria-hidden="true" className="inline-block transition-transform">
            ›
          </span>
          Business numbers (private)
        </summary>
        <Suspense fallback={<p className="mt-4 text-sm text-zinc-500">Loading…</p>}>
          <BusinessStats stats={stats} />
        </Suspense>
      </details>
      {(scans.error || cli.error || appChecks.error) && (
        <p role="alert" className="mt-6 text-sm text-red-300">
          Some numbers couldn&apos;t load. Check migrations 0017 and 0018 have been run.
        </p>
      )}
    </>
  );
}

async function BusinessStats({ stats }: { stats: Stats }) {
  const b = stats.business;
  const db = createAdminClient();
  const [users, installs, ents] = await Promise.all([
    db.auth.admin.listUsers({ page: 1, perPage: 1 }),
    db.from("github_installations").select("id", { count: "exact", head: true }),
    db.from("entitlements").select("user_id, repo, plan").eq("livemode", true).gt("paid_until", new Date().toISOString()),
  ]);
  const totalUsers = (users.data as { total?: number } | null)?.total ?? users.data?.users.length ?? 0;
  const paid = (ents.data ?? []).filter((e) => e.plan === "monthly");
  const payingUsers = new Set(paid.map((e) => e.user_id)).size;
  const mrr = await monthlyRevenue();

  return (
    <div className="mt-5 space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Accounts" value={n(totalUsers)} sub={`${n(b.scanningUsers)} have scanned`} />
        <Tile label="GitHub connections" value={n(installs.count ?? 0)} />
        <Tile label="Apps scanned (full)" value={n(b.apps)} />
        <Tile label="Apps monitored" value={n(paid.length)} sub={`${n(payingUsers)} paying customers`} />
        <Tile label="Sign-up to paid" value={`${totalUsers ? Math.round((payingUsers / totalUsers) * 100) : 0}%`} sub="of all accounts" />
        <Tile
          label="Monthly revenue"
          value={mrr.length ? mrr.map((m) => m.label).join(" + ") : billingOn() ? "0" : "Billing off"}
          sub="active subscriptions, yearly ÷ 12"
        />
        <Tile label="Failed scans" value={`${b.failedPct}%`} />
        <Tile label="Average scan time" value={b.avgScanSeconds ? `${Math.round(b.avgScanSeconds / 6) / 10} min` : "–"} />
      </div>

      <div className="grid gap-6 md:grid-cols-3 text-sm">
        <div>
          <h3 className="font-semibold text-zinc-300">Full scans by trigger</h3>
          <ul className="mt-2 space-y-1">
            {b.triggers.map(([t, c]) => (
              <li key={t} className="flex justify-between">
                <span>{{ manual: "Scan again / first scan", push: "Merges", daily: "Daily checks" }[t] ?? t}</span>
                <span>{n(c)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-zinc-300">AI reviews (cost)</h3>
          <ul className="mt-2 space-y-1">
            <li className="flex justify-between">
              <span>Run (paid for)</span>
              <span>{n(b.aiRun)}</span>
            </li>
            <li className="flex justify-between">
              <span>Reused (free)</span>
              <span>{n(b.aiReused)}</span>
            </li>
            <li className="flex justify-between text-zinc-500">
              <span>Rough cost at ~3p each</span>
              <span>£{((b.aiRun * 3) / 100).toFixed(2)}</span>
            </li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-zinc-300">Free CLI</h3>
          <ul className="mt-2 space-y-1">
            <li className="flex justify-between">
              <span>Run by an AI assistant</span>
              <span>{n(b.cliAgent)}</span>
            </li>
            <li className="flex justify-between">
              <span>Run in a terminal</span>
              <span>{n(b.cliTerminal)}</span>
            </li>
            <li className="flex justify-between">
              <span>CI (not counted above)</span>
              <span>{n(b.cliCi)}</span>
            </li>
            {b.versions.map(([v, c]) => (
              <li key={v} className="flex justify-between text-zinc-500">
                <span>v{v}</span>
                <span>{n(c)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Monthly revenue from active subscriptions, per currency. Yearly plans count as a twelfth. */
async function monthlyRevenue(): Promise<{ label: string }[]> {
  if (!billingOn()) return [];
  const totals = new Map<string, number>();
  try {
    for await (const sub of stripe().subscriptions.list({ status: "active", limit: 100 })) {
      if (!sub.metadata?.user_id) continue; // only BreachFlag subscriptions
      for (const item of sub.items.data) {
        const amount = (item.price.unit_amount ?? 0) * (item.quantity ?? 1);
        const monthly = item.price.recurring?.interval === "year" ? amount / 12 : amount;
        totals.set(sub.currency, (totals.get(sub.currency) ?? 0) + monthly);
      }
    }
  } catch {
    return [{ label: "Stripe unavailable" }];
  }
  const symbol: Record<string, string> = { gbp: "£", usd: "$", eur: "€" };
  return [...totals.entries()].map(([c, minor]) => ({ label: `${symbol[c] ?? c.toUpperCase() + " "}${(minor / 100).toFixed(2)}` }));
}
