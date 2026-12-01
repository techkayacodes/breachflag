import { headers } from "next/headers";
import { currencyForCountry, priceLabel, type Currency } from "@/lib/billing";

// The homepage price list. Visitors see prices in their own currency (pounds
// in the UK, euros in the euro area, dollars elsewhere), the same as checkout.

const FREE = [
  "Your first full scan, all checks",
  "The full report and the prompt that fixes everything",
  "Unlimited quick checks with npx breachflag",
];

const PROTECTION = [
  "Scans every time your code changes",
  "Daily checks of your live site",
  "Alerts on your phone, Slack or Discord",
  "Fix prompts and MCP for your coding agent",
  "Cancel any time from Settings",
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

export function PricingCards({ currency }: { currency: Currency }) {
  const symbol = currency === "gbp" ? "£" : currency === "eur" ? "€" : "$";
  return (
    <div className="mt-14 grid gap-6 lg:grid-cols-2">
      <div className="glass rounded-2xl p-6 sm:p-8">
        <h3 className="text-2xl font-semibold">First scan</h3>
        <p className="mt-4 flex items-baseline gap-2">
          <span className="text-5xl font-semibold tracking-tight">{symbol}0</span>
        </p>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">No card needed. Sign in with GitHub and it starts.</p>
        <List items={FREE} />
      </div>
      <div className="glass rounded-2xl p-6 ring-1 ring-red-600/60 sm:p-8">
        <h3 className="text-2xl font-semibold">Protection</h3>
        <p className="mt-4 flex items-baseline gap-2">
          <span className="text-5xl font-semibold tracking-tight">{priceLabel("monthly", currency)}</span>
          <span className="text-zinc-500">a month</span>
        </p>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">
          For your first app, or {priceLabel("yearly", currency)} a year. Each extra app is{" "}
          {priceLabel("monthly", currency, "extra")} a month ({priceLabel("yearly", currency, "extra")} a year).
        </p>
        <List items={PROTECTION} />
      </div>
    </div>
  );
}

/** Reads the visitor's country, so it must sit inside a Suspense boundary. */
export async function Pricing() {
  const country = (await headers()).get("x-vercel-ip-country");
  return <PricingCards currency={currencyForCountry(country)} />;
}
