import Link from "next/link";
import { signInWithGitHub } from "./login/actions";

// Palette: signal-flag navy and yellow, with a flag red kept for high-severity issues.
// navy #13233F  ink #0E1A30  signal #F2C230  red #C8102E  paper #F4F6F9  slate #5B6474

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
  High: "#C8102E",
  Medium: "#F2C230",
  Low: "#8A93A3",
};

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
      <rect x="2" y="1" width="2" height="22" rx="1" fill="#13233F" />
      <path d="M4 2h14l-4 5 4 5H4z" fill={FLAG_COLOUR[severity]} />
    </svg>
  );
}

function GitHubButton({ tone }: { tone: "light" | "dark" }) {
  return (
    <form action={signInWithGitHub}>
      <button
        type="submit"
        className={`inline-flex items-center gap-2.5 rounded-md px-5 py-3 text-base font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
          tone === "light"
            ? "bg-[#F2C230] text-[#0E1A30] hover:bg-[#F7D35E] focus-visible:ring-[#F2C230] focus-visible:ring-offset-[#13233F]"
            : "bg-[#13233F] text-white hover:bg-[#1E3459] focus-visible:ring-[#13233F] focus-visible:ring-offset-[#F4F6F9]"
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 16 16" width="18" height="18" fill="currentColor">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
        Continue with GitHub
      </button>
    </form>
  );
}

function SampleReport() {
  return (
    <figure className="rounded-lg bg-white text-[#0E1A30] shadow-[0_24px_60px_-20px_rgba(4,12,28,0.6)]">
      <figcaption className="flex items-baseline justify-between gap-4 border-b border-[#E3E7EE] px-5 py-4">
        <span className="font-semibold">Scan of my-saas-app</span>
        <span className="text-sm text-[#5B6474]">6 issues found</span>
      </figcaption>
      <ul>
        {SAMPLE_ISSUES.map((issue, i) => (
          <li
            key={issue.title}
            className="flag-raise flex gap-3 border-b border-[#EEF1F5] px-5 py-3 last:border-b-0"
            style={{ animationDelay: `${250 + i * 140}ms` }}
          >
            <Flag severity={issue.severity} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-[15px] leading-snug font-medium">{issue.title}</p>
              <p className="mt-0.5 truncate text-[13px] text-[#5B6474]">
                <span className="font-semibold text-[#0E1A30]">{issue.severity}</span>
                <span className="px-1.5 text-[#B5BCC8]" aria-hidden="true">/</span>
                {issue.where}
              </p>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-b-lg bg-[#F4F6F9] px-5 py-3">
        <span className="rounded-md bg-[#13233F] px-3 py-1.5 text-sm font-semibold text-white">
          Fix everything we can
        </span>
        <span className="text-xs text-[#5B6474]">Example report</span>
      </div>
    </figure>
  );
}

export default function Home() {
  return (
    <main className="flex-1 font-[family-name:var(--font-archivo)] text-[#0E1A30]">
      <section className="bg-[#13233F] text-white">
        <div className="mx-auto max-w-6xl px-6 pb-20 pt-6 sm:pb-28">
          <nav className="flex items-center justify-between" aria-label="Main">
            <Link href="/" className="flex items-center gap-2 text-lg font-bold [font-stretch:112%]">
              <svg aria-hidden="true" viewBox="0 0 20 24" width="18" height="22">
                <rect x="2" y="1" width="2" height="22" rx="1" fill="#ffffff" />
                <path d="M4 2h14l-4 5 4 5H4z" fill="#F2C230" />
              </svg>
              BreachFlag
            </Link>
            <Link
              href="/login"
              className="rounded-md px-3 py-1.5 text-sm font-medium text-white/90 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2C230]"
            >
              Sign in
            </Link>
          </nav>

          <div className="mt-16 grid items-center gap-14 lg:mt-24 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h1 className="text-[2.75rem] leading-[0.98] font-extrabold tracking-[-0.02em] [font-stretch:125%] sm:text-6xl lg:text-[4.25rem]">
                Your app works.
                <span className="block text-[#F2C230]">Now check it&rsquo;s legal.</span>
              </h1>
              <p className="mt-7 max-w-[34rem] text-lg leading-relaxed text-white/80">
                BreachFlag reads the code behind apps built with Lovable, Base44,
                Bolt and Cursor, and flags what could get you fined, sued or
                pulled from the app store. Then it helps you fix it.
              </p>
              <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-4">
                <GitHubButton tone="light" />
                <a
                  href="#what-we-check"
                  className="text-base font-medium text-white underline decoration-[#F2C230] decoration-2 underline-offset-[6px] hover:decoration-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2C230]"
                >
                  See what we check
                </a>
              </div>
            </div>
            <SampleReport />
          </div>
        </div>
      </section>

      <section id="what-we-check" className="bg-[#F4F6F9]">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
          <h2 className="max-w-2xl text-3xl leading-tight font-bold [font-stretch:118%] sm:text-4xl">
            The rules AI builders don&rsquo;t warn you about
          </h2>
          <p className="mt-4 max-w-2xl text-lg leading-relaxed text-[#5B6474]">
            UK and EU privacy law, cookie rules, consumer law, accessibility and
            app store policies all apply from your first user. These are the
            areas we check.
          </p>
          <dl className="mt-14 grid gap-x-12 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {CHECK_GROUPS.map((group) => (
              <div key={group.name} className="border-t-2 border-[#13233F] pt-5">
                <dt className="text-lg font-bold [font-stretch:110%]">{group.name}</dt>
                <dd className="mt-3">
                  <ul className="space-y-2 text-[#3A4355]">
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

      <section className="bg-white">
        <div className="mx-auto max-w-6xl px-6 py-20 sm:py-28">
          <h2 className="text-3xl leading-tight font-bold [font-stretch:118%] sm:text-4xl">
            How it works
          </h2>
          <ol className="mt-12 grid gap-10 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title}>
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2C230] text-lg font-extrabold"
                >
                  {i + 1}
                </span>
                <h3 className="mt-5 text-xl font-bold">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-[#3A4355]">{step.text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-2xl text-[#5B6474]">
            Built your app in Lovable or Base44? Link it to GitHub from inside
            your builder first. It takes a couple of minutes, and we show you how.
          </p>
        </div>
      </section>

      <section className="bg-[#F4F6F9]">
        <div className="mx-auto grid max-w-6xl gap-14 px-6 py-20 sm:py-28 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl leading-tight font-bold [font-stretch:118%] sm:text-4xl">
              Straight answers, no false comfort
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#3A4355]">
              We never tell you your app is &ldquo;compliant&rdquo;. We tell you
              what we found, why it matters and how to fix it. BreachFlag runs
              automated checks and isn&rsquo;t legal advice, so for full
              assurance, speak to a solicitor.
            </p>
          </div>
          <div>
            <h2 className="text-3xl leading-tight font-bold [font-stretch:118%] sm:text-4xl">
              Pay once, or stay covered
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#3A4355]">
              Buy a one-off full scan, or subscribe and we re-check every time
              you change your code and tell you when something new needs
              fixing. Prices will be announced at launch.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-[#13233F] text-white">
        <div className="mx-auto flex max-w-6xl flex-col items-start gap-8 px-6 py-20 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="max-w-xl text-3xl leading-tight font-bold [font-stretch:118%] sm:text-4xl">
            Find the problems before a regulator does.
          </h2>
          <GitHubButton tone="light" />
        </div>
      </section>
    </main>
  );
}
