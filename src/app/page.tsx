import Link from "next/link";
import { CONTAINER } from "@/components/container";
import { scanMyApp } from "./login/actions";

// Black, white and greys, with red kept for high-severity issues and small accents.

type Severity = "High" | "Medium" | "Low";

const SAMPLE_ISSUES: { severity: Severity; title: string; where: string }[] = [
  { severity: "High", title: "Tracking tools load before cookie consent", where: "src/app/layout.tsx" },
  { severity: "High", title: "Table “profiles” can be read by anyone", where: "supabase/migrations/0001.sql" },
  { severity: "High", title: "Stripe secret key written into the code", where: "src/lib/stripe.ts, line 4" },
  { severity: "High", title: "Users can sign up but can’t delete their account", where: "No delete option found" },
  { severity: "Medium", title: "Privacy policy doesn’t mention OpenAI", where: "src/app/privacy/page.tsx" },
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
];

const CHECK_GROUPS = [
  {
    name: "Privacy and GDPR",
    items: [
      "A privacy policy that matches what your app really collects",
      "Every analytics, AI and payment provider named",
      "A way for users to delete their account and data",
    ],
  },
  {
    name: "Cookies and tracking",
    items: [
      "Trackers that run before anyone clicks Accept",
      "Reject as easy as Accept",
      "Session recording tools that capture what people type",
    ],
  },
  {
    name: "Security",
    items: [
      "API keys and passwords left in the code",
      "Database tables open to anyone with your public key",
      "Payment webhooks that accept fake events",
    ],
  },
  {
    name: "Marketing and consumer law",
    items: [
      "Marketing boxes ticked by default",
      "Missing terms of service",
      "Subscription and refund wording",
    ],
  },
  {
    name: "Accessibility",
    items: [
      "Images with no description for screen readers",
      "Pages with no language set",
      "Forms people can’t use with a keyboard",
    ],
  },
  {
    name: "AI features",
    items: [
      "Telling users when they’re talking to AI",
      "What you send to your AI provider",
      "Whether it can be used to train their models",
    ],
  },
];

const STEPS = [
  {
    title: "Connect GitHub",
    text: "Sign in and choose the repository your app lives in. Read-only access, and you pick exactly which repositories we see.",
  },
  {
    title: "We check the code and the live site",
    text: "BreachFlag reads your code, then visits your live site to see what actually loads, sets cookies and gets sent where.",
  },
  {
    title: "Fix what we found",
    text: "Each issue comes with why it matters and how to fix it. Fix everything we can in one pull request, and keep a to-do list for the rest.",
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
          Fix everything we can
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
                <span className="block text-zinc-400 xl:whitespace-nowrap dark:text-zinc-500">Now check it&rsquo;s legal.</span>
              </h1>
              <p className="mt-7 max-w-[34rem] text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
                BreachFlag reads the code behind apps built with Lovable, Base44,
                Bolt and Cursor, and flags what could get you fined, sued or
                pulled from the app store. Then it helps you fix it.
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
          <h2 className={`max-w-2xl ${H2}`}>The rules AI builders don&rsquo;t warn you about</h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            UK and EU privacy law, cookie rules, consumer law, accessibility and
            app store policies all apply from your first user. These are the
            areas we check.
          </p>
          <dl className="mt-14 grid gap-x-12 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {CHECK_GROUPS.map((group) => (
              <div key={group.name} className="border-t border-zinc-900 pt-5 dark:border-zinc-100">
                <dt className="text-lg font-semibold">{group.name}</dt>
                <dd className="mt-3">
                  <ul className="space-y-2 text-zinc-600 dark:text-zinc-400">
                    {group.items.map((item) => (
                      <li key={item} className="leading-snug">
                        {item}
                      </li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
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
              We never tell you your app is &ldquo;compliant&rdquo;. We tell you
              what we found, why it matters and how to fix it. BreachFlag runs
              automated checks and isn&rsquo;t legal advice, so for full
              assurance, speak to a solicitor.
            </p>
          </div>
          <div>
            <h2 className={H2}>Pay once, or stay covered</h2>
            <dl className="mt-6 grid max-w-xl gap-6 sm:grid-cols-2">
              <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
                <dt className="font-semibold">One-off scan</dt>
                <dd className="mt-1 text-3xl font-semibold tracking-tight">£4.99</dd>
                <dd className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  A full scan of one app, a pull request with every fix we can
                  make, and re-scans for 7 days while you fix the rest.
                </dd>
              </div>
              <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-600">
                <dt className="font-semibold">Monthly</dt>
                <dd className="mt-1 text-3xl font-semibold tracking-tight">
                  £9.99<span className="text-base font-normal text-zinc-500"> a month</span>
                </dd>
                <dd className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  We re-check every time you change your code and flag anything
                  new straight away. Per app, cancel any time.
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      <section className="border-t border-zinc-200 dark:border-zinc-800">
        <div className={`${CONTAINER} flex flex-col items-start gap-8 py-20 sm:flex-row sm:items-center sm:justify-between`}>
          <h2 className={`max-w-xl ${H2}`}>Find the problems before a regulator does.</h2>
          <GitHubButton />
        </div>
      </section>
    </main>
  );
}
