// Billing is on only when Stripe is set up and BREACHFLAG_BILLING isn't "off".
// With it off (a self-hosted copy, or breachflag.com during the free beta),
// every connected app gets full scans and is watched like the monthly plan:
// daily scans, scans on every push, alerts and the MCP connection.
// No imports, so the web app and the scan worker can both use it.

export function billingOn(): boolean {
  return process.env.BREACHFLAG_BILLING !== "off" && Boolean(process.env.STRIPE_SECRET_KEY);
}
