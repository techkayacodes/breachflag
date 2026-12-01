import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { CONTAINER } from "@/components/container";
import { scanMyApp } from "./login/actions";
import { TermsNote } from "@/components/terms-note";
import { Suspense } from "react";
import { CliWelcome } from "@/components/cli-welcome";
import { QuickCheck } from "@/components/landing/quick-check";
import { AREAS } from "@/lib/areas";
import { CATALOG, PILLARS } from "@/lib/catalog";
import { HeroScan } from "@/components/landing/hero-scan";
import { SlotText } from "@/components/landing/slot-text";
import { AgentChat } from "@/components/landing/agent-chat";
import { FromPrice, Pricing, PricingCards } from "@/components/landing/pricing";
import { GitHubStar } from "@/components/github-star";
import { RecentRuleChanges } from "@/components/landing/rule-changes";
import { McpSetup } from "@/components/landing/mcp-setup";

// Black, white and greys, with red kept for high-severity issues and small accents.

const RISKS = [
  {
    stat: "\u00a317.5m",
    name: "Fines",
    text: "UK and EU privacy law applies from your first user, whatever your size. Since February 2026, UK fines for cookie and marketing breaches can reach \u00a317.5 million or 4% of turnover.",
  },
  {
    stat: "3,000+",
    name: "Claims and lawsuits",
    text: "Accessibility and tracking claims are now routine in the US. Over 3,000 website accessibility lawsuits were filed in federal courts in 2025, and small apps are not exempt.",
  },
  {
    stat: "Same day",
    name: "Removal from the app stores",
    text: "Apple and Google pull apps that have no privacy policy or no way to delete an account. Store rules are not law, but a takedown stops your revenue the same day.",
  },
  {
    stat: "72 hours",
    name: "Data breaches",
    text: "An open database or a leaked key is a security problem and a legal one. Once personal data leaks, you have 72 hours to report it under UK and EU law.",
  },
  {
    stat: "No cap",
    name: "Surprise bills",
    text: "An AI endpoint with no limit, or a sign-up form bots can hammer, lets strangers spend your OpenAI, hosting and SMS credit. Missing limits are the most common flaw in AI-built apps.",
  },
  {
    stat: "1 report",
    name: "Lost trust",
    text: "Customers, investors and buyers ask how you handle data. A clear record of what you checked and fixed makes those conversations short.",
  },
];

const EXAMPLES: Record<string, string[]> = {
  compliance: [
    "A privacy policy that matches what your app really collects",
    "Trackers that run before anyone clicks Accept",
    "A way for users to delete their account and data",
    "Subscription, renewal and refund wording",
    "Telling users when they\u2019re talking to AI",
    "Screen reader and keyboard access",
  ],
  security: [
    "Database tables anyone can read with your public key",
    "API and payment keys in your code or Git history",
    "AI endpoints strangers can use to run up your bill",
    "Other users\u2019 data reachable by changing an ID",
    "Paid features unlocked in the browser",
    "Packages with known flaws, or that don\u2019t exist",
  ],
};

const READ_ONLY = [
  "GitHub access is read-only, and you choose which repositories we see",
  "We visit your live site like a normal visitor, and never send attack traffic",
  "Fixes come as a prompt you give your own AI builder, so every change is yours",
  "Optional connections to Supabase or Stripe only accept read-only keys",
];

const STEPS = [
  {
    title: "Connect GitHub",
    text: "Sign in, choose the repository your code lives in and start Monitoring. Access is read-only, and you pick exactly which repositories we see.",
  },
  {
    title: "We run every check",
    text: "BreachFlag reads your code and its history, visits your live site, and checks public records. You watch each step as it happens.",
  },
  {
    title: "Fix it with your AI",
    text: "Each issue says why it matters and how to fix it. Copy one prompt into Claude, Cursor, Lovable or Bolt and it makes the changes. Scan again to confirm.",
  },
];

// Why a one-off scan isn't enough: what keeps changing after it.
const WHY_ONGOING = [
  {
    title: "Every prompt can undo a fix",
    text: "AI builders rewrite whole files at a time. A database rule or key you fixed last week can quietly come back in the next change.",
  },
  {
    title: "New features bring new rules",
    text: "Add sign-ups, payments or analytics and you take on privacy, cookie and consumer law duties the day it ships.",
  },
  {
    title: "Packages get new flaws",
    text: "Security flaws are found in popular packages every week. Code that was safe on Monday can be vulnerable by Friday.",
  },
  {
    title: "Your live site drifts",
    text: "A tag manager can add trackers without any code change, and certificates and settings expire. We check your live site every day.",
  },
  {
    title: "Laws and store rules change",
    text: "Privacy law, AI rules and app store policies are updated through the year. We add checks as they change, and they run on your app automatically.",
  },
  {
    title: "Proof when someone asks",
    text: "Customers, investors and app reviewers ask how you handle data. A dated record of what was checked and fixed answers them.",
  },
];

function GitHubButton() {
  return (
    <form action={scanMyApp}>
      <button
        type="submit"
        className="inline-flex items-center gap-2.5 rounded-lg bg-zinc-900 px-5 py-3 text-base font-medium text-white hover:bg-zinc-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:focus-visible:ring-offset-zinc-950"
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" fill="currentColor">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
        Scan my app
      </button>
    </form>
  );
}

const MCP_STEPS = [
  { title: "Add BreachFlag to your agent", text: "Paste one line into Claude Code, Cursor or any coding agent that supports MCP. No key needed to try it." },
  { title: "Try the free quick check", text: "Ask your agent to check your project. Without Monitoring you get a quick check of your code, so you can see what BreachFlag finds." },
  { title: "Unlock everything with Monitoring", text: "Add your key from Settings for full scans, fix prompts and a check before every merge. Your agent fixes an issue only when you tell it to." },
];

const ALERTS = [
  { title: "Phone and browser", text: "Push notifications, on by default when your app is watched." },
  { title: "Slack or Discord", text: "Straight into the channel your team already watches." },
  { title: "Weekly email", text: "A short summary, if you want one. Off unless you turn it on." },
];

function AlertIcon({ i }: { i: number }) {
  const paths = [
    <path key="0" d="M7 3h10a1 1 0 011 1v16a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1zm4 15h2" />,
    <path key="1" d="M5 5h14v10H9l-4 4V5z" />,
    <path key="2" d="M4 6h16v12H4zM4 7l8 6 8-6" />,
  ];
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" className="text-red-500">
      {paths[i]}
    </svg>
  );
}

const H2 = "text-3xl leading-tight font-semibold tracking-tight sm:text-4xl";

export default function Home() {
  return (
    <main className="flex-1 font-sans">
      <section>
        <div>
          <nav className={`${CONTAINER} flex items-center justify-between pt-6`} aria-label="Main">
            <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <LogoMark height={16} />
              BreachFlag
            </Link>
            <div className="flex items-center gap-1">
            <GitHubStar />
            <a
              href="#pricing"
              className="rounded-lg px-3 py-1.5 text-sm text-zinc-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              Pricing
            </a>
            <Link
              href="/login"
              className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button"
            >
              Sign in
            </Link>
            </div>
          </nav>
        </div>
        <div className={`${CONTAINER} pb-8 sm:pb-12`}>

          <div className="mt-12 grid grid-cols-1 items-center gap-14 lg:mt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:gap-16 xl:gap-20">
            <div>
              <Suspense fallback={null}>
                <CliWelcome />
              </Suspense>
              <p className="mb-6 inline-flex items-center gap-2 rounded-full border border-zinc-800 px-3 py-1 text-sm text-zinc-400">
                <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600" />
                Free quick check, no sign-up
              </p>
              <h1 className="text-[2.6rem] leading-[1.04] font-semibold min-[380px]:text-5xl tracking-tight sm:text-6xl lg:text-[2.6rem] lg:whitespace-nowrap xl:text-[2.95rem]">
                Your software works.
                <span className="block text-zinc-400 dark:text-zinc-500">
                  Now check it&rsquo;s
                  <span className="block">legal and safe.</span>
                </span>
              </h1>
              <p className="mt-7 max-w-[34rem] text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
                BreachFlag checks your software&rsquo;s code against{" "}
                {PILLARS[0].count} compliance rules and {PILLARS[1].count} security checks,
                whether you built it with Lovable, Base44 or a coding agent like
                Cursor or Claude Code. It flags what could get you fined, hacked or hit with a
                surprise bill, then gives you one prompt to fix it.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <GitHubButton />
                <Link
                  href="/sample-report"
                  className="text-base font-medium underline decoration-red-600 decoration-2 underline-offset-[6px] hover:decoration-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:hover:decoration-white"
                >
                  See a sample report
                </Link>
              </div>
              <p className="mt-6 flex items-center gap-2 text-sm text-zinc-400">
                <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="3" y="7" width="10" height="7" rx="1.5" />
                  <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
                </svg>
                Read-only. BreachFlag never changes your code or settings.
              </p>
              <p className="mt-2 text-sm text-zinc-400">
                Full scans and Monitoring from{" "}
                <Suspense fallback="£4.99">
                  <FromPrice />
                </Suspense>{" "}
                a month. <a href="#pricing" className="underline underline-offset-4 hover:text-white">See pricing</a>
              </p>
              <TermsNote className="mt-2" />
              <QuickCheck />
            </div>
            <HeroScan />
          </div>
        </div>
      </section>

      <section id="what-we-check">
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <h2 className={`max-w-2xl ${H2}`}>{CATALOG.length}-point checks</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            Every scan runs every check that applies to your app. Each one ends
            with a clear result: issue found, no evidence found, no issue found,
            or doesn&rsquo;t apply, with the reason.
          </p>
          <div className="mt-14 grid gap-12 lg:grid-cols-2">
            {PILLARS.map((pillar) => (
              <div key={pillar.id} className="glass rounded-2xl p-6 sm:p-8">
                <h3 className="flex items-baseline justify-between gap-4">
                  <span className="text-2xl font-semibold">{pillar.name}</span>
                  <span className="text-zinc-500">{pillar.count} checks</span>
                </h3>
                <p className="mt-2 text-zinc-600 dark:text-zinc-400">{pillar.blurb}</p>
                <ul className="mt-5 space-y-2">
                  {EXAMPLES[pillar.id].map((item) => (
                    <li key={item} className="flex gap-2.5 leading-snug">
                      <span aria-hidden="true" className="mt-[0.5rem] h-1.5 w-1.5 shrink-0 rounded-full bg-red-600" />
                      {item}
                    </li>
                  ))}
                </ul>
                <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
                  {AREAS.filter((a) => a.pillar === pillar.id).map((area) => {
                    const n = CATALOG.filter((c) => c.id.startsWith(`${area.prefix}-`)).length;
                    return n ? (
                      <div key={area.prefix} className="flex justify-between gap-3 border-b border-zinc-200 py-1 dark:border-zinc-800">
                        <dt className="text-zinc-600 dark:text-zinc-400">{area.name}</dt>
                        <dd className="tabular-nums text-zinc-500">{n}</dd>
                      </div>
                    ) : null;
                  })}
                </dl>
              </div>
            ))}
          </div>
          <p className="mt-12">
            <Link
              href="/checks"
              className="text-base font-medium underline decoration-red-600 decoration-2 underline-offset-[6px] hover:decoration-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:hover:decoration-white"
            >
              See all {CATALOG.length} checks
            </Link>
            <span className="px-3 text-zinc-600" aria-hidden="true">
              ·
            </span>
            <Link
              href="/sample-report"
              className="text-base font-medium underline decoration-red-600 decoration-2 underline-offset-[6px] hover:decoration-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:hover:decoration-white"
            >
              See a sample report
            </Link>
          </p>
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} grid items-center gap-12 py-20 sm:py-28 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-16`}>
          <div>
            <h2 className={H2}>Your coding agent sees what we found</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
              MCP is a standard way for AI coding agents to use other tools.
              Connect BreachFlag once, and Claude, Cursor and other agents can
              read your scan results, explain each issue and fix it in your
              code, right where you&rsquo;re already working.
            </p>
            <ol className="mt-9 space-y-6">
              {MCP_STEPS.map((step, i) => (
                <li key={step.title} className="flex gap-4">
                  <span
                    aria-hidden="true"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-red-600/70 text-sm font-semibold text-red-500"
                  >
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{step.title}</h3>
                    <p className="mt-1 leading-relaxed text-zinc-400">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <McpSetup />
            <p className="mt-8 text-sm text-zinc-500">BreachFlag itself still never touches your code.</p>
          </div>
          <AgentChat />
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr] lg:items-baseline lg:gap-20">
            <h2 className={H2}>Why this matters</h2>
            <p className="max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
              AI builders add sign-ups, analytics and payments in seconds, but
              not the privacy policy, cookie consent or database rules those
              features need. The good news: most of what we find takes minutes
              to fix once you know it&rsquo;s there.
            </p>
          </div>
          <dl className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {RISKS.map((risk) => (
              <div key={risk.name} className="glass flex flex-col rounded-2xl p-6 sm:p-7">
                <dt className="mt-4 text-lg font-semibold">{risk.name}</dt>
                <dd className="order-first text-4xl font-semibold tracking-tight text-red-500 tabular-nums">
                  <SlotText text={risk.stat} />
                </dd>
                <dd className="mt-2 leading-relaxed text-zinc-400">{risk.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} py-16 sm:py-20`}>
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16">
            <div>
              <h2 className="text-2xl leading-tight font-semibold tracking-tight sm:text-3xl">Alerts, not inbox clutter</h2>
              <p className="mt-3 leading-relaxed text-zinc-400">
                We only tell you when something new appears or gets worse.
                Nothing changed? You won&rsquo;t hear from us.
              </p>
            </div>
            <ul className="grid gap-4 sm:grid-cols-3">
              {ALERTS.map((a, i) => (
                <li key={a.title} className="glass rounded-2xl p-6">
                  <AlertIcon i={i} />
                  <h3 className="mt-4 font-semibold">{a.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{a.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} grid gap-10 py-20 sm:py-28 lg:grid-cols-[1fr_1.2fr] lg:gap-20`}>
          <div>
            <h2 className={H2}>We only ever read</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
              BreachFlag never changes your code, your database or your
              settings, and it can&rsquo;t break your app. It looks, reports and
              hands you the fix.
            </p>
          </div>
          <ul className="space-y-4 text-lg">
            {READ_ONLY.map((line) => (
              <li key={line} className="flex gap-3 leading-snug">
                <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" className="mt-1 shrink-0 text-red-500" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 8.5l3 3 7-7" />
                </svg>
                {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <h2 className={H2}>How it works</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-red-600/70 text-lg font-semibold text-red-500"
                >
                  {i + 1}
                </span>
                <h3 className="mt-5 text-xl font-semibold">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-zinc-600 dark:text-zinc-400">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-2xl text-zinc-500">
            Built your app in Lovable or Base44? Link it to GitHub from inside
            your builder first. It takes a couple of minutes, and we show you how.
          </p>
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} grid gap-14 py-20 sm:py-28 lg:grid-cols-2`}>
          <div>
            <h2 className={H2}>Straight answers, no false comfort</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
              We never tell you your app is &ldquo;compliant&rdquo; or
              &ldquo;secure&rdquo;. We tell you what we found, why it matters and
              how to fix it. BreachFlag runs automated checks. It isn&rsquo;t
              legal advice or a penetration test, so for full assurance, speak to
              a solicitor or a security firm.
            </p>
          </div>
          <div>
            <h2 className={H2}>New, and getting better every week</h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
              BreachFlag is new. Checks are added and tuned every week, so some
              results may change between scans. If something
              looks wrong or you have an idea, email{" "}
              <a
                href="mailto:contact@breachflag.com"
                className="underline decoration-red-600 decoration-2 underline-offset-4 hover:decoration-zinc-900 dark:hover:decoration-white"
              >
                contact@breachflag.com
              </a>
              . Every message gets read.
            </p>
          </div>
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <h2 className={`max-w-2xl ${H2}`}>Your app changes every day. So do the risks.</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            A one-off check only tells you about today. Monitoring checks again
            every time something changes, and only tells you when there&rsquo;s
            something new to fix.
          </p>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {WHY_ONGOING.map((w) => (
              <div key={w.title} className="glass rounded-2xl p-6">
                <h3 className="font-semibold">{w.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{w.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <Suspense fallback={null}>
        <RecentRuleChanges />
      </Suspense>

      <section id="pricing" className="scroll-mt-8">
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <h2 className={`max-w-2xl ${H2}`}>Pricing</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            Start with the free quick check. Monitoring runs every check on
            your apps and keeps watching them, on one subscription.
          </p>
          <Suspense fallback={<PricingCards initial="gbp" />}>
            <Pricing />
          </Suspense>
          <p className="mt-6 text-sm text-zinc-500">
            Prices include VAT where it applies. Full details are in the{" "}
            <Link href="/terms" className="underline underline-offset-4 hover:text-zinc-300">
              terms
            </Link>
            .
          </p>
        </div>
      </section>

      <section>
        <div className={`${CONTAINER} flex flex-col items-start gap-8 py-20 sm:flex-row sm:items-center sm:justify-between`}>
          <h2 className={`max-w-xl ${H2}`}>Find the problems before a regulator, or an attacker, does.</h2>
          <div>
            <GitHubButton />
            <TermsNote className="mt-3" />
          </div>
        </div>
      </section>
    </main>
  );
}
