import type { Finding } from "@/scanner/types";

// Read-only checks against the services an app runs on. Every request here
// is a GET. Keys are only ever ones the user created as read-only:
// Supabase scoped access tokens (sbp_fc...) with Read permissions, and Stripe
// restricted keys (rk_...) set to Read.

export type ConnectionResult = { findings: Finding[]; ran: string[]; passed: string[]; error?: string };

/** Code findings these checks can overrule: the live service is the source of truth. */
export const AUTHORITATIVE = ["DAT-01", "DAT-05", "AUT-06", "AUT-07", "AUT-14", "CST-23", "ABU-01", "PAY-21", "PAY-09", "PMT-09"];

export function validSupabaseToken(t: string): boolean {
  return /^sbp_fc[A-Za-z0-9_]{20,}$/.test(t.trim());
}
export function validSupabaseRef(r: string): boolean {
  return /^[a-z]{20}$/.test(r.trim());
}
export function validStripeKey(k: string): boolean {
  return /^rk_(live|test)_[A-Za-z0-9]{20,}$/.test(k.trim());
}

type Get = (path: string) => Promise<{ status: number; data: unknown } | null>;

function getter(base: string, headers: Record<string, string>, f: typeof fetch): Get {
  return async (path) => {
    try {
      const res = await f(`${base}${path}`, { method: "GET", headers, signal: AbortSignal.timeout(15_000) });
      const data = await res.json().catch(() => null);
      return { status: res.status, data };
    } catch {
      return null;
    }
  };
}

const ADVISOR_MAP: Record<string, { id: string; title: string; fix: string }> = {
  rls_disabled_in_public: { id: "DAT-01", title: "Supabase says row level security is off on a public table", fix: "Turn on row level security for the table and add owner-only policies." },
  policy_exists_rls_disabled: { id: "DAT-01", title: "Supabase says a table has policies but row level security is off", fix: "Turn on row level security for the table, so its policies apply." },
  security_definer_view: { id: "DAT-05", title: "Supabase says a view skips your security rules", fix: "Recreate the view with security_invoker = on." },
  rls_references_user_metadata: { id: "AUT-16", title: "Supabase says a security rule trusts data users can edit", fix: "Use app_metadata or a table users can't write, not user_metadata, in security rules." },
  auth_users_exposed: { id: "DAT-12", title: "Supabase says user accounts are exposed through the API", fix: "Remove the view or function that exposes auth.users to the public API." },
  auth_leaked_password_protection: { id: "AUT-07", title: "Leaked password protection is off in Supabase", fix: "Turn on leaked password protection in Supabase (Authentication, Providers, Email)." },
  auth_insufficient_mfa_options: { id: "AUT-03", title: "Supabase has too few two-factor options switched on", fix: "Turn on TOTP (authenticator app) multi-factor in Supabase Authentication settings." },
  auth_otp_long_expiry: { id: "AUT-14", title: "Supabase sign-in codes last too long", fix: "Set email OTP expiry to one hour or less." },
};

export async function checkSupabase(ref: string, token: string, f: typeof fetch = fetch): Promise<ConnectionResult> {
  const get = getter(`https://api.supabase.com/v1/projects/${ref}`, { Authorization: `Bearer ${token}`, Accept: "application/json" }, f);
  const findings: Finding[] = [];
  const ran = new Set<string>();
  const passed = new Set<string>();
  const where = `Supabase project ${ref}`;

  const advisors = await get("/advisors/security");
  if (advisors?.status === 401 || advisors?.status === 403) {
    const probe = await get("/config/auth");
    if (probe?.status === 401) return { findings, ran: [], passed: [], error: "Supabase rejected the token. Create a new one and connect again." };
  }
  const lints = (advisors?.data as { lints?: { name: string; level?: string; detail?: string; metadata?: { name?: string } }[] } | null)?.lints;
  if (Array.isArray(lints)) {
    for (const id of new Set(Object.values(ADVISOR_MAP).map((m) => m.id))) ran.add(id);
    const hit = new Set<string>();
    for (const l of lints) {
      const m = ADVISOR_MAP[l.name];
      if (!m || hit.has(m.id)) continue;
      hit.add(m.id);
      findings.push({ checkId: m.id, severity: l.level === "ERROR" ? "high" : "med", title: m.title, detail: (l.detail ?? "").replace(/\s*[—–]\s*/g, ", ").slice(0, 400) || m.title, fix: m.fix, file: where, evidence: l.metadata?.name });
    }
    for (const id of ran) if (!hit.has(id)) passed.add(id);
  }

  const auth = (await get("/config/auth"))?.data as Record<string, unknown> | null;
  if (auth && typeof auth === "object" && "mailer_autoconfirm" in auth) {
    const rule = (id: string, bad: boolean, title: string, detail: string, fix: string, sev: Finding["severity"] = "med") => {
      ran.add(id);
      if (bad) findings.push({ checkId: id, severity: sev, title, detail, fix, file: where });
      else if (!findings.some((x) => x.checkId === id)) passed.add(id);
    };
    rule("AUT-06", auth.mailer_autoconfirm === true, "Supabase confirms emails automatically", "Email confirmation is off on your live project, so anyone can sign up with someone else's address.", "Turn on Confirm email in Supabase (Authentication, Providers, Email).");
    if ("security_captcha_enabled" in auth) rule("ABU-01", auth.security_captcha_enabled !== true, "No bot check on sign-up in Supabase", "CAPTCHA protection is off for sign-ups and sign-ins on your live project.", "Turn on CAPTCHA protection in Supabase (Authentication, Attack Protection) with Cloudflare Turnstile.");
    if ("external_anonymous_users_enabled" in auth) rule("CST-23", auth.external_anonymous_users_enabled === true && auth.security_captcha_enabled !== true, "Anonymous sign-ins with no bot check", "Anonymous sign-ins are on and CAPTCHA is off, so anyone can create unlimited accounts.", "Turn on CAPTCHA, or turn anonymous sign-ins off.", "low");
    if ("password_min_length" in auth) rule("AUT-07", Number(auth.password_min_length) < 8 || auth.password_hibp_enabled === false, "Weak password settings in Supabase", `Minimum password length is ${auth.password_min_length}${auth.password_hibp_enabled === false ? " and leaked password protection is off" : ""}.`, "Set the minimum length to 8 or more and turn on leaked password protection.", "low");
    if ("mailer_otp_exp" in auth) rule("AUT-14", Number(auth.mailer_otp_exp) > 3600, "Email sign-in links last too long", `Email links and codes stay valid for ${Math.round(Number(auth.mailer_otp_exp) / 3600)} hours.`, "Set email OTP expiry to 3600 seconds or less.");
  }

  const net = (await get("/network-restrictions"))?.data as { config?: { dbAllowedCidrs?: string[] }; status?: string } | null;
  const ssl = (await get("/ssl-enforcement"))?.data as { currentConfig?: { database?: boolean } } | null;
  if (net?.config || ssl?.currentConfig) {
    ran.add("HST-10");
    const open = !net?.config?.dbAllowedCidrs || net.config.dbAllowedCidrs.includes("0.0.0.0/0");
    const noSsl = ssl?.currentConfig?.database === false;
    if (open || noSsl) {
      findings.push({ checkId: "HST-10", severity: "med", title: "Your database accepts connections from anywhere", detail: `${open ? "There are no network restrictions, so the database can be reached from any address" : ""}${open && noSsl ? ", and " : ""}${noSsl ? "SSL isn't enforced" : ""}. A leaked database password is then all an attacker needs.`, fix: "Add network restrictions (allow only your servers) and turn on Enforce SSL in Supabase (Database settings).", file: where });
    } else passed.add("HST-10");
  }

  const backups = (await get("/database/backups"))?.data as { pitr_enabled?: boolean; backups?: unknown[] } | null;
  if (backups && Array.isArray(backups.backups)) {
    ran.add("MON-01");
    if (!backups.pitr_enabled && backups.backups.length === 0) {
      findings.push({ checkId: "MON-01", severity: "high", title: "No backups on your Supabase project", detail: "Supabase shows no backups for this project. One bad migration or deleted table loses your users' data for good.", fix: "Upgrade to a plan with daily backups (or add point-in-time recovery), then test a restore.", file: where });
    } else passed.add("MON-01");
  }
  return { findings, ran: [...ran], passed: [...passed] };
}

export async function checkStripe(key: string, f: typeof fetch = fetch): Promise<ConnectionResult> {
  const get = getter("https://api.stripe.com/v1", { Authorization: `Bearer ${key}`, "Stripe-Version": "2026-11-18.endive" }, f);
  const findings: Finding[] = [];
  const ran = new Set<string>();
  const passed = new Set<string>();
  const where = "Your Stripe account";

  const tax = await get("/tax/settings");
  if (tax?.status === 401) return { findings, ran: [], passed: [], error: "Stripe rejected the key. Create a new restricted key and connect again." };
  const taxStatus = (tax?.data as { status?: string } | null)?.status;
  if (taxStatus) {
    ran.add("PAY-21");
    if (taxStatus !== "active") findings.push({ checkId: "PAY-21", severity: "high", title: "Stripe Tax isn't switched on", detail: "Selling digital services to consumers abroad means charging their VAT or sales tax, from the first sale in the EU. Stripe Tax isn't active on your account.", fix: "Finish setting up Stripe Tax (Settings, Tax) and turn on automatic tax in your checkout.", file: where });
    else passed.add("PAY-21");
  }
  const portals = (await get("/billing_portal/configurations?active=true&limit=10"))?.data as { data?: { features?: { subscription_cancel?: { enabled?: boolean } } }[] } | null;
  if (Array.isArray(portals?.data)) {
    ran.add("PAY-09");
    if (!portals.data.some((c) => c.features?.subscription_cancel?.enabled)) findings.push({ checkId: "PAY-09", severity: "high", title: "Customers can't cancel in the Stripe portal", detail: "Your customer portal doesn't let people cancel. If they signed up online, they must be able to cancel online just as easily.", fix: "Turn on Cancel subscriptions in Stripe (Settings, Billing, Customer portal).", file: where });
    else passed.add("PAY-09");
  }
  const hooks = (await get("/webhook_endpoints?limit=20"))?.data as { data?: { url: string; status: string; enabled_events: string[] }[] } | null;
  if (Array.isArray(hooks?.data) && hooks.data.length) {
    ran.add("PMT-09");
    const events = new Set(hooks.data.filter((h) => h.status === "enabled").flatMap((h) => h.enabled_events));
    const missing = ["customer.subscription.deleted", "invoice.payment_failed"].filter((e) => !events.has(e) && !events.has("*"));
    if (missing.length) findings.push({ checkId: "PMT-09", severity: "med", title: "Stripe doesn't tell your app when people stop paying", detail: `Your webhook isn't subscribed to ${missing.join(" or ")}, so access can continue after a cancellation or a failed payment.`, fix: "Add those events to your webhook endpoint in Stripe and handle them in your app.", file: where });
    else passed.add("PMT-09");
  }
  const account = (await get("/account"))?.data as { business_profile?: { support_email?: string | null; support_phone?: string | null; url?: string | null } } | null;
  if (account?.business_profile) {
    ran.add("PAY-30");
    const bp = account.business_profile;
    if (!bp.support_email && !bp.support_phone) findings.push({ checkId: "PAY-30", severity: "med", title: "No support contact on your Stripe account", detail: "Customers see your support email or phone on receipts and statements. Without one, disputes and chargebacks go up.", fix: "Add a support email in Stripe (Settings, Public details).", file: where });
    else passed.add("PAY-30");
  }
  return { findings, ran: [...ran], passed: [...passed] };
}
