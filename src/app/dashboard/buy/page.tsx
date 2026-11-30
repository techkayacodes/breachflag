import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { headers } from "next/headers";
import { billingOn, checkoutCurrency, PLANS, priceLabel } from "@/lib/billing";
import { createAdminClient } from "@/lib/supabase/admin";
import { COMPLIANCE, SECURITY_CHECKS } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { startCheckout } from "../actions";

export const metadata: Metadata = { title: "Choose a plan | BreachFlag" };

type BuySearchParams = Promise<{ repo?: string; cancelled?: string; error?: string }>;

const FEATURES = [
  `All ${COMPLIANCE.length} compliance and ${SECURITY_CHECKS.length} security checks, as often as you like`,
  "Checked every day, and every time your code changes",
  "One prompt your AI builder can use to fix every issue",
  "Alerts on your phone, Slack or Discord when something new appears",
  "Your coding agent (Claude, Cursor) can see and fix the issues",
  "Cancel any time",
];

export default function BuyPage({ searchParams }: { searchParams: BuySearchParams }) {
  // Nothing to buy when billing is off.
  if (!billingOn()) redirect("/dashboard");
  return (
    <div className="max-w-3xl">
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
  const { repo = "", cancelled, error } = await searchParams;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) redirect("/dashboard");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const name = repo.split("/")[1];
  const currency = await checkoutCurrency(createAdminClient(), user.id, (await headers()).get("x-vercel-ip-country"));

  return (
    <section className="mt-8">
      <h1 className="text-3xl font-semibold tracking-tight">Keep {name} protected</h1>
      <p className="mt-2 text-zinc-400">
        You&apos;ve had your free full scan. Protection keeps scanning {name} as it changes and tells you the moment
        something new turns up. Prices include VAT where it applies.
      </p>
      {cancelled && <p className="mt-6 rounded-lg bg-zinc-900 p-3 text-sm text-zinc-300">Payment cancelled. You haven&apos;t been charged.</p>}
      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-red-950 p-3 text-sm text-red-100">
          We couldn&apos;t start the payment just now. Please try again in a minute.
        </p>
      )}
      <div className="mt-8 rounded-xl border border-zinc-700 p-6">
        <p className="text-lg font-semibold">Protection</p>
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
                  {plan === "monthly" ? "Start monthly" : "Pay yearly, about 2 months free"}
                </span>
              </button>
            </form>
          ))}
        </div>
      </div>
      <p className="mt-6 text-xs text-zinc-500">
        Payments are handled by Stripe. Protection is for one app and renews until you cancel, which you can do any
        time from Settings. Cancel within 14 days of first subscribing and we&apos;ll refund that first payment in full.
      </p>
    </section>
  );
}
