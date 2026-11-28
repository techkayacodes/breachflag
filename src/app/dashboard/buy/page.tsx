import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { billingOn, PASS_DAYS, PLANS } from "@/lib/billing";
import { COMPLIANCE, SECURITY_CHECKS } from "@/lib/catalog";
import { createClient } from "@/lib/supabase/server";
import { startCheckout } from "../actions";

export const metadata: Metadata = { title: "Choose a plan | BreachFlag" };

type BuySearchParams = Promise<{ repo?: string; cancelled?: string; error?: string }>;

const FEATURES = {
  pass: [
    `All ${COMPLIANCE.length} compliance and ${SECURITY_CHECKS.length} security checks`,
    "One prompt your AI builder can use to fix every issue",
    `Scan again as often as you like for ${PASS_DAYS} days`,
  ],
  monthly: [
    "Everything in the one-off scan",
    "Checked every day, and every time your code changes",
    "Alerts only when something new appears or gets worse",
    "Alerts on your phone, Slack or Discord",
    "Your coding agent (Claude, Cursor) can see and fix the issues",
    "Cancel any time",
  ],
};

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

  return (
    <section className="mt-8">
      <h1 className="text-3xl font-semibold tracking-tight">Scan {name}</h1>
      <p className="mt-2 text-zinc-400">Pick how you&apos;d like to pay. Prices include VAT where it applies.</p>
      {cancelled && <p className="mt-6 rounded-lg bg-zinc-900 p-3 text-sm text-zinc-300">Payment cancelled. You haven&apos;t been charged.</p>}
      {error && (
        <p role="alert" className="mt-6 rounded-lg bg-red-950 p-3 text-sm text-red-100">
          We couldn&apos;t start the payment just now. Please try again in a minute.
        </p>
      )}
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {(["pass", "monthly"] as const).map((plan) => (
          <form
            key={plan}
            action={startCheckout}
            className={`flex flex-col rounded-xl border p-6 ${plan === "monthly" ? "border-zinc-400" : "border-zinc-800"}`}
          >
            <input type="hidden" name="repo" value={repo} />
            <input type="hidden" name="plan" value={plan} />
            <p className="text-lg font-semibold">{PLANS[plan].name}</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">{PLANS[plan].price}</p>
            <ul className="mt-5 flex-1 space-y-2 text-sm text-zinc-300">
              {FEATURES[plan].map((f) => (
                <li key={f} className="flex gap-2">
                  <span aria-hidden="true" className="text-red-500">✓</span>
                  {f}
                </li>
              ))}
            </ul>
            <button
              type="submit"
              className="mt-6 rounded-lg bg-white px-4 py-2.5 font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              {plan === "pass" ? "Pay £4.99 and scan" : "Subscribe for £9.99 a month"}
            </button>
          </form>
        ))}
      </div>
      <p className="mt-6 text-xs text-zinc-500">
        Payments are handled by Stripe. Because your scan starts straight away, you&apos;ll be asked to agree that your
        14-day right to cancel ends once it&apos;s complete. The monthly plan renews each month until you cancel, which
        you can do any time from Settings.
      </p>
    </section>
  );
}
