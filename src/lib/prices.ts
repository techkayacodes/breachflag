// Prices and currencies. Safe to use in the browser (no secrets, no Stripe).

export const PLANS = {
  monthly: { name: "Monthly", per: "a month", interval: "month" as const, mode: "subscription" as const },
  yearly: { name: "Yearly", per: "a year", interval: "year" as const, mode: "subscription" as const },
};
export type PlanId = keyof typeof PLANS;

// Rounded prices in each currency, in the smallest unit (pence or cents).
// Visitors see their own country's currency first and can switch: pounds in
// the UK, euros in the euro area, Australian and Canadian dollars in those
// countries, US dollars everywhere else.
export const PRICES = {
  gbp: { symbol: "£", first: { monthly: 499, yearly: 4900 }, extra: { monthly: 399, yearly: 3900 } },
  usd: { symbol: "$", first: { monthly: 599, yearly: 5900 }, extra: { monthly: 499, yearly: 4900 } },
  eur: { symbol: "€", first: { monthly: 599, yearly: 5900 }, extra: { monthly: 499, yearly: 4900 } },
  aud: { symbol: "A$", first: { monthly: 899, yearly: 8900 }, extra: { monthly: 699, yearly: 6900 } },
  cad: { symbol: "C$", first: { monthly: 799, yearly: 7900 }, extra: { monthly: 599, yearly: 5900 } },
} as const;
export type Currency = keyof typeof PRICES;
export const CURRENCIES = Object.keys(PRICES) as Currency[];
export const CURRENCY_NAMES: Record<Currency, string> = {
  gbp: "GBP £",
  usd: "USD $",
  eur: "EUR €",
  aud: "AUD A$",
  cad: "CAD C$",
};
/** The cookie that remembers a visitor's chosen currency. */
export const CURRENCY_COOKIE = "bf_currency";

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && value in PRICES;
}
/** The first app on a subscription, or each extra one. */
export type Seat = "first" | "extra";

const GBP_COUNTRIES = new Set(["GB", "IM", "JE", "GG"]);
const EUR_COUNTRIES = new Set([
  "AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES",
  "AD", "MC", "SM", "VA", "ME", "XK",
]);

/** The currency for a visitor's country (a two-letter code). Pounds if unknown. */
export function currencyForCountry(country: string | null | undefined): Currency {
  const c = (country ?? "").toUpperCase();
  if (!c || GBP_COUNTRIES.has(c)) return "gbp";
  if (c === "AU") return "aud";
  if (c === "CA") return "cad";
  return EUR_COUNTRIES.has(c) ? "eur" : "usd";
}

/** The visitor's chosen currency if they picked one, otherwise their country's. */
export function visitorCurrency(country: string | null | undefined, chosen: string | null | undefined): Currency {
  return isCurrency(chosen) ? chosen : currencyForCountry(country);
}

/** A price for display, such as "£4.99" or "$59". */
export function priceLabel(plan: PlanId, currency: Currency, seat: Seat = "first"): string {
  const minor = PRICES[currency][seat][plan];
  const whole = minor % 100 === 0;
  return `${PRICES[currency].symbol}${whole ? minor / 100 : (minor / 100).toFixed(2)}`;
}
