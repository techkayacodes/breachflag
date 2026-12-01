import { cookies, headers } from "next/headers";
import { CURRENCY_COOKIE, priceLabel, visitorCurrency } from "@/lib/prices";
import { PricingCards } from "./pricing-cards";

async function currency() {
  const [h, c] = await Promise.all([headers(), cookies()]);
  return visitorCurrency(h.get("x-vercel-ip-country"), c.get(CURRENCY_COOKIE)?.value);
}

/** Reads the visitor's country and choice, so it must sit inside a Suspense boundary. */
export async function Pricing() {
  return <PricingCards initial={await currency()} />;
}

/** "£4.99", the monthly price for a first app in the visitor's currency. */
export async function FromPrice() {
  return <>{priceLabel("monthly", await currency())}</>;
}

export { PricingCards };
