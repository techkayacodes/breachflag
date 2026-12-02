import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/legal-page";
import { ScanCta } from "@/components/scan-cta";
import { FixPanel } from "@/app/dashboard/scans/[id]/fix-panel";
import { areaOf, areaOrder } from "@/lib/areas";
import { PILLARS, pillarOf } from "@/lib/catalog";
import { checkPath } from "@/lib/check-guides";
import { buildFixPrompt } from "@/lib/fix-prompt";
import sample from "@/lib/sample-report.json";

// A real report from scanning a small demo app (test/fixtures/leaky-app), so
// people can see what they get before connecting GitHub. Regenerate the data
// with `npm run sample-report`.

export const metadata: Metadata = {
  title: "Sample report | BreachFlag",
  description: "See a real BreachFlag report: leaked keys, open Supabase tables, cookie consent and payment issues found in a demo AI-built app, each with a fix.",
  alternates: { canonical: "https://breachflag.com/sample-report" },
};

type Severity = "high" | "med" | "low";
type Finding = (typeof sample.findings)[number] & { severity: Severity; file?: string; line?: number; evidence?: string };

const SEVERITY: Record<Severity, { label: string; className: string }> = {
  high: { label: "High", className: "text-red-500" },
  med: { label: "Medium", className: "text-zinc-200" },
  low: { label: "Low", className: "text-zinc-400" },
};
const ORDER: Record<Severity, number> = { high: 0, med: 1, low: 2 };

export default function SampleReportPage() {
  const findings = sample.findings as Finding[];
  const counts = sample.counts as Record<Severity, number>;
  const prompt = buildFixPrompt({
    repo: `you/${sample.app}`,
    findings: findings.map((f) => ({
      check_id: f.checkId,
      severity: f.severity,
      title: f.title,
      detail: f.detail,
      fix: f.fix,
      evidence: f.file || f.evidence ? { file: f.file ?? null, line: f.line ?? null, excerpt: f.evidence ?? null } : null,
      source: "code",
    })),
  });

  const groups = new Map<string, Finding[]>();
  for (const f of findings) groups.set(areaOf(f.checkId), [...(groups.get(areaOf(f.checkId)) ?? []), f]);
  const sorted = [...groups.entries()]
    .map(([area, list]) => [area, list.sort((a, b) => ORDER[a.severity] - ORDER[b.severity])] as const)
    .sort((a, b) => Math.min(...a[1].map((f) => ORDER[f.severity])) - Math.min(...b[1].map((f) => ORDER[f.severity])) || areaOrder(a[0]) - areaOrder(b[0]));

  return (
    <LegalPage title="Sample report" dated={false} wide>
      <p className="max-w-3xl">
        This is a real BreachFlag report from scanning <strong>{sample.app}</strong>, a small demo app with the kinds
        of mistakes AI builders often make. The keys in it are fake. Your report looks the same, with your own code,
        files and line numbers.
      </p>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="rounded-xl p-5 glass">
        <p className="text-sm text-zinc-400">
          {sample.checksRun} checks on {sample.filesScanned} files. Services found: {sample.vendors.join(", ")}.
        </p>
        <dl className="mt-4 grid grid-cols-3 gap-4">
          {(["high", "med", "low"] as const).map((s) => (
            <div key={s}>
              <dt className="text-sm text-zinc-500">{SEVERITY[s].label}</dt>
              <dd className={`text-3xl font-semibold ${counts[s] ? SEVERITY[s].className : "text-zinc-600"}`}>{counts[s]}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="min-w-0 [&>*:first-child]:mt-0 [&>*:first-child]:h-full">
        <FixPanel count={findings.length} prompt={prompt} />
      </div>
      </div>

      {PILLARS.map((pillar) => {
        const pillarGroups = sorted.filter(([, list]) => pillarOf(list[0].checkId) === pillar.id);
        if (!pillarGroups.length) return null;
        return (
          <section key={pillar.id} className="mt-8 border-t border-zinc-800 pt-6">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-100">{pillar.name}</h2>
            {pillarGroups.map(([area, list]) => (
              <section key={area} className="mt-6">
                <h3 className="text-lg font-semibold text-zinc-100">
                  {area}
                  <span className="ml-2 text-sm font-normal text-zinc-500">{list.length}</span>
                </h3>
                <ol className="mt-3 grid gap-3 xl:grid-cols-2">
                  {list.map((f, i) => (
                    <li key={`${f.checkId}-${i}`} className="min-w-0 rounded-xl border border-zinc-800 p-5 [overflow-wrap:anywhere]">
                      <p className="text-sm">
                        <span className={`font-semibold ${SEVERITY[f.severity].className}`}>{SEVERITY[f.severity].label}</span>
                        <span className="px-2 text-zinc-600" aria-hidden="true">/</span>
                        <Link href={checkPath(f.checkId)} className="text-zinc-500 underline-offset-4 hover:underline">
                          {f.checkId}
                        </Link>
                      </p>
                      <h4 className="mt-1 text-lg font-semibold text-zinc-100">{f.title}</h4>
                      {f.file && (
                        <p className="mt-1 break-all text-sm text-zinc-500">
                          {f.file}
                          {f.line ? `, line ${f.line}` : ""}
                        </p>
                      )}
                      <p className="mt-3">{f.detail}</p>
                      {f.evidence && (
                        <p className="mt-3 overflow-x-auto rounded bg-zinc-900 px-3 py-2 font-mono text-sm text-zinc-300">{f.evidence}</p>
                      )}
                      <p className="mt-3">
                        <span className="font-semibold text-white">How to fix: </span>
                        {f.fix}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </section>
        );
      })}

      <p className="max-w-3xl text-sm text-zinc-500">
        This sample is the free code check. The full scan also checks your Git history, visits your live site like a
        real visitor, reviews your privacy policy and terms, and can watch your app every day.
      </p>
      <ScanCta />
    </LegalPage>
  );
}
