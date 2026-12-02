import "server-only";
import { cookies } from "next/headers";
import type { User } from "@supabase/supabase-js";
import { isFreeAccount } from "./billing";

// Customer view: lets the owner (a FREE_GITHUB_LOGINS account) switch off their
// free access and use BreachFlag exactly as a paying customer would, buy page,
// checkout, adding apps, cancelling and all. Payments go through Stripe's test
// mode (STRIPE_TEST_SECRET_KEY), so test cards work and no real money moves.
// Only the owner can turn it on, and it's remembered in a cookie per browser.

export const CUSTOMER_VIEW_COOKIE = "bf_customer_view";

/** Stripe test keys are set, so customer view can work. */
export function customerViewReady(): boolean {
  return Boolean(process.env.STRIPE_TEST_SECRET_KEY);
}

/** True when this owner account has customer view switched on. Always false for everyone else. */
export async function inCustomerView(user: User | null | undefined): Promise<boolean> {
  if (!user || !isFreeAccount(user) || !customerViewReady()) return false;
  return (await cookies()).get(CUSTOMER_VIEW_COOKIE)?.value === "1";
}
