import Link from "next/link";
import { CONTAINER } from "@/components/container";
import { scanMyApp } from "./login/actions";
import { AREAS } from "@/lib/areas";
import { CATALOG, PILLARS } from "@/lib/catalog";

// Black, white and greys, with red kept for high-severity issues and small accents.

type Severity = "High" | "Medium" | "Low";

const SAMPLE_ISSUES: { severity: Severity; title: string; where: string }[] = [
  { severity: "High", title: "Tracking tools load before cookie consent", where: "src/app/layout.tsx" },
  { severity: "High", title: "Table “profiles” can be read by anyone", where: "supabase/migrations/0001.sql" },
  { severity: "High", title: "AI chat endpoint anyone can call, with no limit", where: "src/app/api/chat/route.ts" },
  { severity: "High", title: "Users can sign up but can’t delete their account", where: "No delete option found" },
  { severity: "Medium", title: "Stripe key deleted, but still in your Git history", where: "Commit 3f2a9c1, .env" },
  { severity: "Low", title: "Page language not set for screen readers", where: "src/app/layout.tsx" },
];

const FLAG_COLOUR: Record<Severity, string> = {
  High: "#dc2626",
  Medium: "#71717a",
  Low: "#d4d4d8",
};

const RISKS = [
  {
    name: "Fines",
    text: "UK and EU privacy law applies from your first user, whatever your size. Since February 2026, UK fines for cookie and marketing breaches can reach \u00a317.5 million or 4% of turnover.",
  },
  {
    name: "Claims and lawsuits",
    text: "Accessibility and tracking claims are now routine in the US. Over 3,000 website accessibility lawsuits were filed in federal courts in 2025, and small apps are not exempt.",
  },
  {
    name: "Removal from the app stores",
    text: "Apple and Google pull apps that have no privacy policy or no way to delete an account. Store rules are not law, but a takedown stops your revenue the same day.",
  },
  {
    name: "Data breaches",
    text: "An open database or a leaked key is a security problem and a legal one. Once personal data leaks, you have 72 hours to report it under UK and EU law.",
  },
  {
    name: "Surprise bills",
    text: "An AI endpoint with no limit, or a sign-up form bots can hammer, lets strangers spend your OpenAI, hosting and SMS credit. Missing limits are the most common flaw in AI-built apps.",
  },
  {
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
    text: "Sign in and choose the repository your app lives in. Access is read-only, and you pick exactly which repositories we see.",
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

function Flag({ severity, className = "" }: { severity: Severity; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 24" width="20" height="24" className={className}>
      <rect x="2" y="1" width="2" height="22" rx="1" className="fill-zinc-900 dark:fill-zinc-100" />
      <path d="M4 2h14l-4 5 4 5H4z" fill={FLAG_COLOUR[severity]} />
    </svg>
  );
}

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

function SampleReport() {
  return (
    <figure className="rounded-xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <figcaption className="flex items-baseline justify-between gap-4 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
        <span className="font-semibold">Scan of my-saas-app</span>
        <span className="text-sm text-zinc-500">6 issues found</span>
      </figcaption>
      <ul>
        {SAMPLE_ISSUES.map((issue, i) => (
          <li
            key={issue.title}
            className="flag-raise flex gap-3 border-b border-zinc-100 px-5 py-3 last:border-b-0 dark:border-zinc-800"
            style={{ animationDelay: `${250 + i * 140}ms` }}
          >
            <Flag severity={issue.severity} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-[15px] leading-snug font-medium">{issue.title}</p>
              <p className="mt-0.5 truncate text-[13px] text-zinc-500">
                <span
                  className={`font-semibold ${
                    issue.severity === "High" ? "text-red-500" : "text-zinc-700 dark:text-zinc-300"
                  }`}
                >
                  {issue.severity}
                </span>
                <span className="px-1.5 text-zinc-300 dark:text-zinc-600" aria-hidden="true">/</span>
                {issue.where}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-zinc-200 bg-zinc-50 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-950">
        <span className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-zinc-900">
          Copy fix prompt
        </span>
        <span className="text-xs text-zinc-500">Example report</span>
      </div>
    </figure>
  );
}

const H2 = "text-3xl leading-tight font-semibold tracking-tight sm:text-4xl";

export default function Home() {
  return (
    <main className="flex-1 font-sans">
      <section>
        <div className={`${CONTAINER} pb-20 pt-6 sm:pb-28`}>
          <nav className="flex items-center justify-between" aria-label="Main">
            <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <svg aria-hidden="true" viewBox="0 0 20 24" width="16" height="20">
                <rect x="2" y="1" width="2" height="22" rx="1" className="fill-zinc-900 dark:fill-zinc-100" />
                <path d="M4 2h14l-4 5 4 5H4z" fill="#dc2626" />
              </svg>
              BreachFlag
            </Link>
            <Link
              href="/login"
              className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-zinc-700 dark:hover:bg-zinc-900"
            >
              Sign in
            </Link>
          </nav>

          <div className="mt-16 grid grid-cols-1 items-center gap-14 lg:mt-24 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h1 className="text-[2.6rem] leading-[1.02] font-semibold min-[380px]:text-5xl tracking-tight sm:text-6xl xl:text-[4rem]">
                Your app works.
                <span className="block text-zinc-400 xl:whitespace-nowrap dark:text-zinc-500">Now check it&rsquo;s legal and safe.</span>
              </h1>
              <p className="mt-7 max-w-[34rem] text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
                BreachFlag checks apps built with Lovable, Base44, Bolt and Cursor
                against {PILLARS[0].count} compliance rules and {PILLARS[1].count} security
                checks. It flags what could get you fined, hacked or hit with a
                surprise bill, then gives you one prompt to fix it.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <GitHubButton />
                <a
                  href="#what-we-check"
                  className="text-base font-medium underline decoration-red-600 decoration-2 underline-offset-[6px] hover:decoration-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:hover:decoration-white"
                >
                  See what we check
                </a>
              </div>
              <p className="mt-6 flex items-center gap-2 text-sm text-zinc-400">
                <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <rect x="3" y="7" width="10" height="7" rx="1.5" />
                  <path d="M5.5 7V5a2.5 2.5 0 015 0v2" />
                </svg>
                Read-only. BreachFlag never changes your code or settings.
              </p>
            </div>
            <SampleReport />
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-200 dark:border-zinc-800">
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <div className="grid gap-12 lg:grid-cols-[1fr_1.2fr] lg:gap-20">
            <div>
              <h2 className={H2}>Why this matters</h2>
              <div className="mt-5 max-w-xl space-y-4 text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
                <p>
                  AI builders make it easy to ship an app in a weekend. They
                  add sign-ups, analytics and payments in seconds, but not the
                  privacy policy, cookie consent or database rules those
                  features legally need.
                </p>
                <p>
                  The good news: most of what we find takes minutes to fix
                  once you know it&rsquo;s there. Getting it right early also
                  makes your app easier to trust, easier to get approved on the
                  app stores, and easier to sell or raise money for later.
                </p>
              </div>
            </div>
            <dl className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
              {RISKS.map((risk) => (
                <div key={risk.name}>
                  <dt className="flex items-start gap-2.5 text-lg font-semibold">
                    <span aria-hidden="true" className="mt-[0.6rem] h-2 w-2 shrink-0 rounded-full bg-red-600" />
                    {risk.name}
                  </dt>
                  <dd className="mt-2 leading-relaxed text-zinc-600 dark:text-zinc-400">{risk.text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      <section id="what-we-check" className="border-t border-zinc-200 dark:border-zinc-800">
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <h2 className={`max-w-2xl ${H2}`}>Two things we check, {CATALOG.length} checks in all</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            Every scan runs every check that applies to your app. Each one ends
            with a clear result: issue found, no evidence found, no issue found,
            or doesn&rsquo;t apply, with the reason.
          </p>
          <div className="mt-14 grid gap-12 lg:grid-cols-2">
            {PILLARS.map((pillar) => (
              <div key={pillar.id} className="border-t border-zinc-900 pt-6 dark:border-zinc-100">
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
          </p>
        </div>
      </section>

      <section className="border-t border-zinc-200 dark:border-zinc-800">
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
                <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" className="mt-1 shrink-0 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M3 8.5l3 3 7-7" />
                </svg>
                {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="border-t border-zinc-200 dark:border-zinc-800">
        <div className={`${CONTAINER} py-20 sm:py-28`}>
          <h2 className={H2}>How it works</h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-300 text-lg font-semibold dark:border-zinc-700"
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

      <section className="border-t border-zinc-200 dark:border-zinc-800">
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
            <h2 className={H2}>Pay once, or stay covered</h2>
            <dl className="mt-6 grid max-w-xl gap-6 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
                <dt className="font-semibold">One-off scan</dt>
                <dd className="mt-1 text-3xl font-semibold tracking-tight">£4.99</dd>
                <dd className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  A full scan of one app, a ready-made fix prompt for your AI
                  builder, and re-scans for 7 days while you fix the rest.
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-600">
                <dt className="font-semibold">Monthly</dt>
                <dd className="mt-1 text-3xl font-semibold tracking-tight">
                  £9.99<span className="text-base font-normal text-zinc-500"> a month</span>
                </dd>
                <dd className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  Checked every day and on every code change. Alerts on your
                  phone, Slack, Discord or Telegram only when something new
                  appears, and your coding agent (Claude, Cursor) sees the
                  issues too. Per app, cancel any time.
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-200 dark:border-zinc-800">
        <div className={`${CONTAINER} flex flex-col items-start gap-8 py-20 sm:flex-row sm:items-center sm:justify-between`}>
          <h2 className={`max-w-xl ${H2}`}>Find the problems before a regulator, or an attacker, does.</h2>
          <GitHubButton />
        </div>
      </section>
    </main>
  );
}
