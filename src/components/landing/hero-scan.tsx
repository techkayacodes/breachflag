"use client";

import { LogoMark } from "@/components/logo";
import { useClock, usePrefersReducedMotion } from "./motion";

// The hero graphic: a scan that runs, shows what it's checking, finds issues,
// then opens the worst one with its fix prompt. Loops.

type Severity = "High" | "Medium" | "Low";
type Area = "Compliance" | "Security";

const SCAN_END = 6400;
const LOOP = 17000;

const STEPS = [
  { label: "Reading your repository", start: 0, end: 900, subs: ["package.json", "src/app/layout.tsx", "supabase/migrations", "src/app/api/chat/route.ts"] },
  {
    label: "Checking 150 security checks",
    start: 900,
    end: 2500,
    subs: ["Row level security", "Keys in the code", "Limits on AI endpoints", "Paid features in the browser", "Package advisories"],
  },
  {
    label: "Checking 292 compliance rules",
    start: 2500,
    end: 4500,
    subs: ["Privacy policy vs data collected", "Cookie consent before tracking", "Account deletion", "Refund and renewal wording", "Telling users about AI", "Screen reader labels"],
  },
  { label: "Visiting your live site", start: 4500, end: 5400, subs: ["Cookies on first load", "Page language", "Security headers", "Sign-up form limits"] },
  { label: "Searching Git history", start: 5400, end: SCAN_END, subs: ["Commit 3f2a9c1", "Commit 9b81e04", "Commit 12cd7aa", "Commit 5e0d2b9"] },
];

// In the order they're found, so the list fills from the top.
const ISSUES: { severity: Severity; title: string; area: Area; at: number }[] = [
  { severity: "High", title: "Profiles table open to anyone", area: "Security", at: 1350 },
  { severity: "High", title: "AI chat endpoint has no limit", area: "Security", at: 2050 },
  { severity: "Medium", title: "Sign-up form has no rate limit", area: "Security", at: 2350 },
  { severity: "High", title: "Tracking runs before consent", area: "Compliance", at: 2950 },
  { severity: "High", title: "Users can\u2019t delete their account", area: "Compliance", at: 3600 },
  { severity: "Medium", title: "Renewal terms not shown at checkout", area: "Compliance", at: 4200 },
  { severity: "Low", title: "Page language not set", area: "Compliance", at: 4950 },
  { severity: "Medium", title: "Stripe key in your Git history", area: "Security", at: 5950 },
];

const PILLARS: { name: Area; total: number; clear: number; from: number; to: number }[] = [
  { name: "Compliance", total: 292, clear: 241, from: 2500, to: 4500 },
  { name: "Security", total: 150, clear: 128, from: 900, to: 2500 },
];

// What the scan spots about the app as it reads the repository.
const STACK: { name: string; at: number }[] = [
  { name: "Next.js", at: 150 },
  { name: "Supabase", at: 320 },
  { name: "Stripe", at: 480 },
  { name: "OpenAI", at: 640 },
  { name: "Google Analytics", at: 800 },
];

// Counters along the bottom: what the scan has covered so far.
const COVERAGE: { label: string; total: number; from: number; to: number }[] = [
  { label: "Files read", total: 184, from: 0, to: 900 },
  { label: "Live site pages", total: 12, from: 4500, to: 5400 },
  { label: "Commits searched", total: 214, from: 5400, to: SCAN_END },
];

const FIX_PROMPT =
  "Turn on row level security for the profiles table and add a policy so each user can only read their own row…";

const COLOUR: Record<Severity, string> = { High: "#dc2626", Medium: "#71717a", Low: "#d4d4d8" };

const clamp = (n: number) => Math.min(1, Math.max(0, n));

function SeverityMark({ severity }: { severity: Severity }) {
  return (
    <svg aria-hidden="true" viewBox="-12 0 24 32" width="9" height="12" className="mt-1 shrink-0">
      <polygon points="0,0 12,0 0,16 12,32 0,32 -12,16" fill={COLOUR[severity]} />
    </svg>
  );
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3 w-3 shrink-0 animate-spin rounded-full border-[1.5px] border-red-500/25 border-t-red-500"
    />
  );
}

function Tick() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" className="shrink-0 text-zinc-400">
      <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function HeroScan() {
  const reduced = usePrefersReducedMotion();
  const clock = useClock(!reduced, LOOP);
  const t = reduced ? LOOP - 1 : clock;

  const done = t >= SCAN_END;
  const progress = clamp(t / SCAN_END);
  const typed = Math.floor(clamp((t - SCAN_END - 900) / 2600) * FIX_PROMPT.length);

  return (
    <figure className="glass flex h-full flex-col overflow-hidden rounded-2xl" aria-label="Example BreachFlag scan">
      <figcaption className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-white/10 px-5 py-3.5">
        <span className="flex items-center gap-2 font-semibold">
          <LogoMark height={11} />
          my-saas-app
        </span>
        <span className="flex items-center gap-2 text-[13px] text-zinc-500 tabular-nums">
          {done ? (
            "Scanned just now"
          ) : (
            <>
              <Spinner />
              Scanning {Math.round(progress * 100)}%
            </>
          )}
        </span>
        <span
          aria-hidden="true"
          className="absolute bottom-0 left-0 h-px bg-red-500 transition-opacity duration-500"
          style={{ width: `${progress * 100}%`, opacity: done ? 0 : 1 }}
        />
      </figcaption>

      <div className="grid grid-cols-2 divide-x divide-white/10">
        {PILLARS.map((p) => {
          const checked = Math.round(clamp((t - p.from) / (p.to - p.from)) * p.total);
          const issues = ISSUES.filter((i) => i.area === p.name && t >= i.at).length;
          return (
            <div key={p.name} className="px-5 py-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm text-zinc-400">{p.name}</span>
                <span className={`whitespace-nowrap text-sm font-semibold tabular-nums ${issues ? "text-red-500" : "text-zinc-600"}`}>
                  {issues} {issues === 1 ? "issue" : "issues"}
                </span>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                <div className="flex h-full gap-0.5" style={{ width: `${(checked / p.total) * 100}%` }}>
                  {issues > 0 && <span className="bg-red-600" style={{ width: `${Math.max(6, issues * 3)}%` }} />}
                  <span className="flex-1 bg-white/30" />
                </div>
              </div>
              <p className="mt-2 text-xs text-zinc-500 tabular-nums">
                {checked >= p.total ? `${p.clear} checks clear` : `${checked} of ${p.total} checked`}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 px-5 py-3 text-xs">
        <span className="mr-1 text-zinc-500">Built with</span>
        {STACK.map((tech) => (
          <span
            key={tech.name}
            className="rounded-full border border-white/10 px-2 py-0.5 text-zinc-300 transition-opacity duration-500"
            style={{ opacity: t >= tech.at ? 1 : 0 }}
          >
            {tech.name}
          </span>
        ))}
      </div>

      <div className="grid flex-1 border-t border-white/10 md:min-h-[23.5rem] md:grid-cols-2 md:divide-x md:divide-white/10">
        <ul className="border-b border-white/10 md:border-b-0">
          {ISSUES.map((issue, i) => {
            const shown = t >= issue.at;
            const selected = done && i === 0;
            return (
              <li
                key={issue.title}
                className={`flex items-start gap-2.5 border-b border-white/[0.06] px-4 py-2 transition-all duration-500 last:border-b-0 ${
                  selected ? "bg-white/[0.06]" : ""
                } ${i > 2 ? "hidden md:flex" : ""}`}
                style={{ opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(6px)" }}
              >
                <SeverityMark severity={issue.severity} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] leading-snug font-medium">{issue.title}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    <span className={issue.severity === "High" ? "text-red-500" : "text-zinc-400"}>{issue.severity}</span>
                    <span className="px-1.5 text-zinc-600" aria-hidden="true">/</span>
                    {issue.area}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="grid min-h-[23.5rem] overflow-hidden md:min-h-0">
          {/* While scanning: what it's doing right now */}
          <ol
            className="flex flex-col gap-3 p-4 transition-opacity duration-500 [grid-area:1/1]"
            style={{ opacity: done ? 0 : 1 }}
            aria-hidden={done}
          >
            {STEPS.map((step) => {
              const state = t >= step.end ? "done" : t >= step.start ? "running" : "waiting";
              const sub = step.subs[Math.floor(Math.max(0, t - step.start) / 140) % step.subs.length];
              return (
                <li key={step.label} className={`text-[13px] ${state === "waiting" ? "text-zinc-600" : "text-zinc-200"}`}>
                  <span className="flex items-center gap-2">
                    {state === "done" ? <Tick /> : state === "running" ? <Spinner /> : <span className="h-3 w-3 shrink-0 rounded-full border border-zinc-700" />}
                    {step.label}
                  </span>
                  {state === "running" && <span className="mt-0.5 block truncate pr-2 pl-5 font-mono text-[11px] text-zinc-500">{sub}</span>}
                </li>
              );
            })}
          </ol>

          {/* When done: the worst issue, opened */}
          <div
            className="flex flex-col gap-3.5 p-4 transition-all duration-500 [grid-area:1/1]"
            style={{ opacity: done ? 1 : 0, transform: done ? "none" : "translateY(6px)" }}
            aria-hidden={!done}
          >
            <div>
              <p className="text-[13.5px] font-semibold">{ISSUES[0].title}</p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                Anyone with your public key can download every user&rsquo;s email and name. That&rsquo;s a data breach
                you&rsquo;d have to report.
              </p>
            </div>
            <pre className="glass-inset overflow-hidden rounded-lg px-3 py-2.5 font-mono text-[11px] leading-relaxed text-zinc-400">
              <span className="block text-zinc-600">supabase/migrations/0001.sql</span>
              <span className="block">create table profiles (</span>
              <span className="block">  email text, name text</span>
              <span className="-mx-3 block bg-red-950/60 px-3 text-red-300">);  -- no row level security</span>
            </pre>
            <div className="glass-inset rounded-lg p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-300">Fix prompt for your AI</span>
                <span className="rounded bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-900">Copy</span>
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-zinc-500">
                {FIX_PROMPT.slice(0, typed)}
                <span className="invisible">{FIX_PROMPT.slice(typed)}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-white/10 border-t border-white/10">
        {COVERAGE.map((c) => (
          <div key={c.label} className="px-5 py-3">
            <dt className="text-[11px] text-zinc-500">{c.label}</dt>
            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-zinc-200">
              {Math.round(clamp((t - c.from) / (c.to - c.from)) * c.total)}
            </dd>
          </div>
        ))}
      </dl>
      <p className="flex items-center justify-between gap-3 border-t border-white/10 px-5 py-2 text-[11px] text-zinc-600">
        <span className="transition-opacity duration-500" style={{ opacity: done ? 1 : 0 }}>
          Monitoring: next scan on your next push
        </span>
        <span>Example report</span>
      </p>
    </figure>
  );
}
