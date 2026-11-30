// BreachFlag's own statistics, worked out from scans, findings and the CLI's
// anonymous counts. Everything here is counts and percentages: no app names,
// code or personal data. See src/app/admin/page.tsx.

import { catalogItem } from "./catalog";
import { checkPath } from "./check-guides";

export type ScanLite = {
  user_id: string;
  target: string;
  status: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  trigger: string | null;
  high: number;
  med: number;
  low: number;
  builders: string[];
  resolved: number;
  ai_at: string | null;
};
export type CliLite = {
  created_at: string;
  version: string;
  high: number;
  med: number;
  low: number;
  check_ids: string[];
  builders: string[];
  agent: boolean;
  ci: boolean;
};
export type AppChecks = { user_id: string; target: string; check_ids: string[] };

/** Headline "% of apps with…" groups. */
export const HEADLINES: { label: string; ids: string[] }[] = [
  { label: "A secret key exposed in code or a public variable", ids: ["KEY-01", "KEY-02", "KEY-03", "KEY-04", "KEY-05", "KEY-06", "KEY-07"] },
  { label: "A database anyone can read or change", ids: ["DAT-01", "DAT-02", "DAT-06", "DAT-13"] },
  { label: "Trackers with no proper cookie consent", ids: ["CKS-01", "CKS-02", "CKS-03", "CKS-06"] },
  { label: "No privacy policy", ids: ["PRV-01"] },
  { label: "An AI endpoint anyone can use on their bill", ids: ["CST-01", "CST-02"] },
  { label: "No way to delete an account", ids: ["PRV-11", "APP-04"] },
];

const DAY = 24 * 3600_000;
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);
const appKey = (r: { user_id: string; target: string }) => `${r.user_id}\u0000${r.target}`;

export type IssueRow = { id: string; title: string; href: string; apps: number; pct: number; week: number; lastWeek: number };

export function buildStats(input: {
  now: Date;
  scans: ScanLite[];
  cli: CliLite[];
  appChecks: AppChecks[];
  appChecksWeek: AppChecks[];
  appChecksLastWeek: AppChecks[];
}) {
  const { now, scans } = input;
  const weekAgo = now.getTime() - 7 * DAY;
  const cli = input.cli.filter((c) => !c.ci);
  const done = scans.filter((s) => s.status === "done");

  // Each app's first finished scan, and its latest.
  const first = new Map<string, ScanLite>();
  const latest = new Map<string, ScanLite>();
  for (const s of [...done].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (!first.has(appKey(s))) first.set(appKey(s), s);
    latest.set(appKey(s), s);
  }
  // A "sample" is one app's first look: a first full scan, or one CLI run.
  const samples = [
    ...[...first.values()].map((s) => ({ issues: s.high + s.med + s.low, high: s.high, builders: latest.get(appKey(s))?.builders ?? [] })),
    ...cli.map((c) => ({ issues: c.high + c.med + c.low, high: c.high, builders: c.builders })),
  ];
  const appsChecked = samples.length;

  // Which checks each app or CLI run found.
  const found = [...input.appChecks.map((a) => new Set(a.check_ids)), ...cli.map((c) => new Set(c.check_ids))];
  const share = (ids: string[]) => found.filter((set) => ids.some((id) => set.has(id))).length;
  const headlines = HEADLINES.map((h) => ({ label: h.label, pct: pct(share(h.ids), appsChecked) }));

  const tally = (rows: Set<string>[]) => {
    const m = new Map<string, number>();
    for (const set of rows) for (const id of set) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  };
  const all = tally(found);
  const week = tally([
    ...input.appChecksWeek.map((a) => new Set(a.check_ids)),
    ...cli.filter((c) => new Date(c.created_at).getTime() >= weekAgo).map((c) => new Set(c.check_ids)),
  ]);
  const lastWeek = tally([
    ...input.appChecksLastWeek.map((a) => new Set(a.check_ids)),
    ...cli
      .filter((c) => {
        const t = new Date(c.created_at).getTime();
        return t < weekAgo && t >= weekAgo - 7 * DAY;
      })
      .map((c) => new Set(c.check_ids)),
  ]);
  const issues: IssueRow[] = [...all.entries()]
    .map(([id, apps]) => ({
      id,
      title: catalogItem(id)?.check ?? id,
      href: checkPath(id),
      apps,
      pct: pct(apps, appsChecked),
      week: week.get(id) ?? 0,
      lastWeek: lastWeek.get(id) ?? 0,
    }))
    .sort((a, b) => b.apps - a.apps || a.id.localeCompare(b.id));
  const rising = [...issues].filter((i) => i.week >= 2).sort((a, b) => b.week - b.lastWeek - (a.week - a.lastWeek))[0] ?? null;

  // Builders: how many apps, average issues on a first look, and % with a high issue.
  const byBuilder = new Map<string, { apps: number; issues: number; high: number }>();
  for (const s of samples) {
    for (const b of s.builders.length ? s.builders : ["Unknown"]) {
      const row = byBuilder.get(b) ?? { apps: 0, issues: 0, high: 0 };
      row.apps++;
      row.issues += s.issues;
      if (s.high > 0) row.high++;
      byBuilder.set(b, row);
    }
  }
  const builders = [...byBuilder.entries()]
    .map(([name, r]) => ({ name, apps: r.apps, avgIssues: Math.round((r.issues / r.apps) * 10) / 10, pctHigh: pct(r.high, r.apps) }))
    .sort((a, b) => b.apps - a.apps);

  const firstIssues = [...first.values()].reduce((n, s) => n + s.high + s.med + s.low, 0);
  const fixed = done.reduce((n, s) => n + s.resolved, 0);
  const recent = (t: string) => new Date(t).getTime() >= weekAgo;

  const durations = done
    .filter((s) => s.started_at && s.finished_at)
    .map((s) => new Date(s.finished_at!).getTime() - new Date(s.started_at!).getTime())
    .filter((ms) => ms > 0);
  const triggers = new Map<string, number>();
  for (const s of scans) triggers.set(s.trigger ?? "manual", (triggers.get(s.trigger ?? "manual") ?? 0) + 1);
  const aiRun = done.filter((s) => s.ai_at && s.started_at && s.ai_at >= s.started_at).length;
  const aiReused = done.filter((s) => s.ai_at && s.started_at && s.ai_at < s.started_at).length;
  const versions = new Map<string, number>();
  for (const c of input.cli) versions.set(c.version, (versions.get(c.version) ?? 0) + 1);

  return {
    public: {
      generatedAt: now.toISOString(),
      totalScans: done.length + cli.length,
      fullScans: done.length,
      cliScans: cli.length,
      scansThisWeek: done.filter((s) => recent(s.created_at)).length + cli.filter((c) => recent(c.created_at)).length,
      appsChecked,
      avgIssues: appsChecked ? Math.round((samples.reduce((n, s) => n + s.issues, 0) / appsChecked) * 10) / 10 : 0,
      pctWithHigh: pct(samples.filter((s) => s.high > 0).length, appsChecked),
      pctFixed: firstIssues ? Math.min(100, pct(fixed, firstIssues)) : 0,
      issuesFixed: fixed,
      headlines,
      issues,
      rising,
      builders,
    },
    business: {
      apps: first.size,
      scanningUsers: new Set(scans.map((s) => s.user_id)).size,
      failedPct: pct(scans.filter((s) => s.status === "failed").length, scans.length),
      avgScanSeconds: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length / 1000) : 0,
      triggers: [...triggers.entries()].sort((a, b) => b[1] - a[1]),
      aiRun,
      aiReused,
      cliAgent: cli.filter((c) => c.agent).length,
      cliTerminal: cli.filter((c) => !c.agent).length,
      cliCi: input.cli.length - cli.length,
      versions: [...versions.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    },
  };
}

export type Stats = ReturnType<typeof buildStats>;

/** GitHub logins allowed to see /admin: ADMIN_GITHUB_LOGINS, or FREE_GITHUB_LOGINS if that isn't set. */
export function adminLogins(env: Record<string, string | undefined> = process.env): string[] {
  return (env.ADMIN_GITHUB_LOGINS || env.FREE_GITHUB_LOGINS || "")
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
