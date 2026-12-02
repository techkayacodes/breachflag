"use client";

import { useState } from "react";
import { CopyButton } from "@/components/copy-button";
import { CurrencyPicker } from "@/components/currency-picker";
import { CURRENCY_COOKIE, priceLabel, type Currency } from "@/lib/prices";

// The homepage price list, with a currency switcher. It starts on the
// visitor's own currency and remembers a choice in a cookie, so checkout
// charges in the same one.

const FREE = [
  "About 280 code checks on your own computer",
  "Run it yourself or through Claude, Cursor or any coding agent",
  "Your agent explains each issue and can fix it",
  "No sign-up, nothing uploaded",
];

const MONITORING = [
  "All 442 checks: your code, Git history, live site and an AI review of your policies",
  "A scan every time your code changes, so new issues are caught the same day",
  "A daily check of your live site, its trackers, headers and certificates",
  "Alerts on your phone, Slack or Discord, only when something new appears",
  "One prompt that fixes everything, and MCP so your coding agent sees the results",
  "A record of what was checked and fixed, for customers, investors and app stores",
];

function Tick() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className="mt-1 shrink-0 text-red-500">
      <path d="M3 8.5l3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="mt-6 space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5 leading-snug">
          <Tick />
          {item}
        </li>
      ))}
    </ul>
  );
}

export function PricingCards({ initial }: { initial: Currency }) {
  const [currency, setCurrency] = useState<Currency>(initial);
  const choose = (c: Currency) => {
    setCurrency(c);
    document.cookie = `${CURRENCY_COOKIE}=${c}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`;
  };
  return (
    <>
      <div className="mt-8">
        <CurrencyPicker value={currency} onChange={choose} />
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="glass flex flex-col rounded-2xl p-6 sm:p-8">
          <h3 className="text-2xl font-semibold">Quick check</h3>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="text-5xl font-semibold tracking-tight">Free</span>
          </p>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            Run <code className="rounded bg-black px-1.5 py-0.5 text-[0.9em] text-zinc-200">npx breachflag</code> in your
            app&rsquo;s folder.
          </p>
          <List items={FREE} />
          <div className="mt-8 rounded-lg border border-zinc-800 bg-black p-4">
            <p className="text-sm text-zinc-400">Or paste this into Claude, Cursor or any coding agent:</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <code className="text-[13px] text-zinc-100">Run npx breachflag on my app and fix everything high</code>
              <CopyButton text="Run npx breachflag on my app and fix everything high" />
            </div>
          </div>
          <p className="mt-auto pt-6 text-sm text-zinc-500">
            Want every check, your live site and alerts? That&rsquo;s Monitoring.
          </p>
        </div>
        <div className="glass flex flex-col rounded-2xl p-6 ring-1 ring-red-600/60 sm:p-8">
          <h3 className="text-2xl font-semibold">Monitoring</h3>
          <p className="mt-4 flex items-baseline gap-2">
            <span className="text-5xl font-semibold tracking-tight">{priceLabel("monthly", currency)}</span>
            <span className="text-zinc-500">a month</span>
          </p>
          <p className="mt-2 text-zinc-600 dark:text-zinc-400">
            For your first app, or {priceLabel("yearly", currency)} a year (about two months free). Each extra app is{" "}
            {priceLabel("monthly", currency, "extra")} a month ({priceLabel("yearly", currency, "extra")} a year).
          </p>
          <List items={MONITORING} />
          <p className="mt-auto pt-6 text-sm text-zinc-500">
            Cancel any time from Settings. Cancel within 14 days and we&rsquo;ll refund your first payment in full.
          </p>
        </div>
      </div>
    </>
  );
}
