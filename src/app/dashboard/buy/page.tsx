import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { SubmitButton } from "@/components/submit-button";
import { inCustomerView } from "@/lib/customer-view";
import { billingOn, checkoutCurrency, CURRENCIES, CURRENCY_COOKIE, PLANS, priceLabel, protectionBundle } from "@/lib/billing";
import { CURRENCY_NAMES } from "@/lib/prices";
import { createAdminClient } from "@/lib/supabase/admin";
import { COMPLIANCE, SECURITY_CHECKS } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { addToProtection, startCheckout } from "../actions";

export const metadata: Metadata = { title: "Choose a plan | BreachFlag" };

type BuySearchParams = Promise<{ repo?: string; cancelled?: string; error?: string; currency?: string }>;

const FEATURES = [
  `All ${COMPLIANCE.length} compliance and ${SECURITY_CHECKS.length} security checks, starting with a full scan straight away`,
  "Your code, Git history, live site and an AI review of your privacy policy and terms",
  "Checked every day, and every time your code changes",
  "One prompt your AI builder can use to fix every issue",
  "Alerts on your phone, Slack or Discord when something new appears",
  "Your coding agent (Claude, Cursor) can see and fix the issues",
  "Cancel any time",
];

export default function BuyPage({ searchParams }: { searchParams: BuySearchParams }) {
  return (
    <div className="max-w-5xl">
      <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
        Back to your apps
      </Link>
      <Suspense fallback={<p className="mt-8 text-sm text-zinc-500">Loading…</p>}>
        <Plans searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Plans({ searchParams }: { searchParams: BuySearchParams }) {
  const { repo = "", cancelled, error, currency: picked } = await searchParams;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) redirect("/dashboard");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const test = await inCustomerView(user);
  // Nothing to buy when billing is off (except in the owner's customer view).
  if (!billingOn() && !test) redirect("/dashboard");
  const name = repo.split("/")[1];
  const admin = createAdminClient();
  const bundle = await protectionBundle(admin, user.id, test).catch(() => null);
  if (bundle?.repos.includes(repo)) redirect(`/dashboard/app/${repo}`);
  const chosen = picked ?? (await cookies()).get(CURRENCY_COOKIE)?.value;
  const currency =
    bundle?.currency ?? (await checkoutCurrency(admin, user.id, (await headers()).get("x-vercel-ip-country"), chosen, test));

  return (
    <section className="mt-8">
      <h1 className="text-3xl font-semibold tracking-tight">{bundle ? `Add ${name} to Monitoring` : `Start Monitoring for ${name}`}</h1>
      <p className="mt-2 text-zinc-400">
        Monitoring runs the full scan on {name} now, then keeps checking it every day and every time your code changes,
        and tells you the moment something new turns up. Prices include VAT where it applies.
      </p>
      {cancelled && <p className="mt-6 rounded-lg bg-zinc-900 p-3 text-sm text-zinc-300">Payment cancelled. You haven&apos;t been charged.</p>}
      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-red-950 p-3 text-sm text-red-100">
          {error === "consent"
            ? "Please tick the box to confirm you'd like Monitoring to start straight away."
            : error === "add"
              ? "We couldn't add this app just now, or the payment didn't go through. You haven't been charged. Please try again, or check your card in Settings."
              : "We couldn't start the payment just now. Please try again in a minute."}
        </p>
      )}
      {bundle && (
        <div className="mt-8 rounded-xl border border-zinc-700 p-6">
          <p className="text-lg font-semibold">Add {name} to your Monitoring</p>
          <p className="mt-2 text-sm text-zinc-400">
            You already monitor {bundle.repos.length} app{bundle.repos.length === 1 ? "" : "s"}. Each extra app is{" "}
            <span className="text-white">
              {priceLabel(bundle.plan, bundle.currency, "extra")} {PLANS[bundle.plan].per}
            </span>
            , on the same subscription. Today you&apos;re charged for the rest of this{" "}
            {bundle.plan === "yearly" ? "year" : "month"}, then it renews with your other apps until you cancel. Stop
            protecting it any time in Settings.
          </p>
          <form action={addToProtection} className="mt-5">
            <input type="hidden" name="repo" value={repo} />
            <label className="mb-4 flex items-start gap-3 text-sm text-zinc-300">
              <input type="checkbox" name="consent" value="yes" required className="mt-1 h-4 w-4 shrink-0 accent-red-600" />
              <span>
                I agree to the{" "}
                <Link href="/terms" className="underline underline-offset-4">
                  Terms
                </Link>{" "}
                and ask for Monitoring of {name} to start straight away. If I cancel within 14 days, I can ask for a full
                refund of this app&apos;s first charge.
              </span>
            </label>
            <SubmitButton
              pending="Adding…"
              className="rounded-lg bg-white px-4 py-2.5 font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              Monitor {name} for {priceLabel(bundle.plan, bundle.currency, "extra")} {PLANS[bundle.plan].per}
            </SubmitButton>
          </form>
        </div>
      )}
      {!bundle && (
      <div className="mt-8 rounded-xl border border-zinc-700 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg font-semibold">Monitoring</p>
          <nav aria-label="Currency" className="flex flex-wrap gap-1 rounded-lg border border-zinc-800 p-1">
            {CURRENCIES.map((c) => (
              <Link
                key={c}
                href={`/dashboard/buy?repo=${encodeURIComponent(repo)}&currency=${c}`}
                aria-current={c === currency ? "true" : undefined}
                replace
                scroll={false}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${c === currency ? "bg-white text-zinc-900" : "text-zinc-400 hover:text-white"}`}
              >
                {CURRENCY_NAMES[c]}
              </Link>
            ))}
          </nav>
        </div>
        <ul className="mt-4 space-y-2 text-sm text-zinc-300">
          {FEATURES.map((f) => (
            <li key={f} className="flex gap-2">
              <span aria-hidden="true" className="text-red-500">✓</span>
              {f}
            </li>
          ))}
        </ul>
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {(["monthly", "yearly"] as const).map((plan) => (
            <form key={plan} action={startCheckout}>
              <input type="hidden" name="repo" value={repo} />
              <input type="hidden" name="plan" value={plan} />
              <input type="hidden" name="currency" value={currency} />
              <button
                type="submit"
                className={`w-full rounded-lg px-4 py-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black ${
                  plan === "monthly" ? "bg-white text-zinc-900 hover:bg-zinc-200" : "border border-zinc-600 text-white hover:border-zinc-400"
                }`}
              >
                <span className="block text-2xl font-semibold tracking-tight">
                  {priceLabel(plan, currency)} <span className="text-sm font-normal">{PLANS[plan].per}</span>
                </span>
                <span className={`block text-sm ${plan === "monthly" ? "text-zinc-600" : "text-zinc-400"}`}>
                  {plan === "monthly" ? "Start monthly and scan now" : "Pay yearly, about 2 months free"}
                </span>
                <span className={`mt-1 block text-xs ${plan === "monthly" ? "text-zinc-600" : "text-zinc-500"}`}>
                  Extra apps {priceLabel(plan, currency, "extra")} {PLANS[plan].per} each
                </span>
              </button>
            </form>
          ))}
        </div>
      </div>
      )}
      <p className="mt-6 text-xs text-zinc-500">
        Payments are handled by Stripe. Monitoring renews until you cancel, which you can do any time from Settings.
        Each app you add later costs less and goes on the same bill. Cancel within 14 days of first subscribing and we&apos;ll refund that first payment in full.
        Not ready? The free quick check, <code className="text-zinc-300">npx breachflag</code>, runs about 280 checks on your own computer.
      </p>
    </section>
  );
}
