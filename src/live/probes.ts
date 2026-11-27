import { resolveMx, resolveTxt } from "node:dns/promises";
import { safeFetch } from "@/lib/url-safety";
import type { Finding } from "@/scanner/types";
import { SHARED_HOSTS } from "./vendors";

// Checks done with plain HTTP requests and DNS, no browser needed.

export type ProbeOptions = { allowPrivate?: boolean };

async function get(url: string, opts: ProbeOptions, init: RequestInit = {}) {
  try {
    const res = await safeFetch(url, { ...init, allowPrivate: opts.allowPrivate, timeoutMs: 8000 });
    const text = res.status === 200 ? (await res.text()).slice(0, 200_000) : "";
    return { res, text };
  } catch {
    return null;
  }
}

/** HTTPS, security headers, CORS, exposed files and security.txt. */
export async function headerAndFileProbes(site: URL, opts: ProbeOptions): Promise<Finding[]> {
  const findings: Finding[] = [];
  const home = await get(site.href, opts);
  if (!home) return findings;
  const h = home.res.headers;
  const isHttps = site.protocol === "https:";

  // SEC-09: HTTPS, redirect from http, HSTS.
  const problems: string[] = [];
  if (!isHttps) problems.push("the site is served over plain http");
  else {
    const plain = await get(`http://${site.host}/`, opts, { redirect: "manual" });
    if (plain && plain.res.status === 200) problems.push("http:// pages load without redirecting to https://");
    if (!h.get("strict-transport-security")) problems.push("no Strict-Transport-Security header");
  }
  if (/<(script|img|iframe|link)[^>]+(src|href)=["']http:\/\//i.test(home.text)) problems.push("some files load over plain http (mixed content)");
  if (problems.length > 0) {
    findings.push({
      checkId: "SEC-09",
      severity: isHttps ? "med" : "high",
      title: "HTTPS isn't fully enforced",
      detail: `On your live site, ${problems.join("; ")}. Without these, logins and personal data can be intercepted on public Wi-Fi.`,
      fix: "Redirect every http:// request to https://, and send Strict-Transport-Security: max-age=31536000; includeSubDomains. Most hosts have a setting for both.",
      file: site.href,
    });
  }

  // SEC-10: security headers.
  const csp = h.get("content-security-policy") ?? "";
  const missing: string[] = [];
  if (!csp) missing.push("Content-Security-Policy");
  if (!h.get("x-frame-options") && !/frame-ancestors/i.test(csp)) missing.push("X-Frame-Options (or frame-ancestors)");
  if (!/nosniff/i.test(h.get("x-content-type-options") ?? "")) missing.push("X-Content-Type-Options");
  if (!h.get("referrer-policy")) missing.push("Referrer-Policy");
  if (missing.length >= 2) {
    findings.push({
      checkId: "SEC-10",
      severity: "med",
      title: `${missing.length} security headers missing`,
      detail: `Your site doesn't send ${missing.join(", ")}. These stop other sites framing yours to trick users, and limit the damage if a script is injected.`,
      fix: "Add the headers in your host's config (vercel.json, netlify.toml, _headers) or your framework's headers setting. Start with X-Frame-Options: DENY, X-Content-Type-Options: nosniff and Referrer-Policy: strict-origin-when-cross-origin.",
      file: site.href,
    });
  }

  // ABU-08: framing protection on its own.
  if (!h.get("x-frame-options") && !/frame-ancestors/i.test(csp)) {
    findings.push({
      checkId: "ABU-08",
      severity: "low",
      title: "Your pages can be framed by other sites",
      detail: "Without X-Frame-Options or a frame-ancestors rule, another site can load yours invisibly and trick visitors into clicking buttons (clickjacking).",
      fix: "Send X-Frame-Options: DENY, or Content-Security-Policy: frame-ancestors 'self'.",
      file: site.href,
    });
  }

  // SEC-12: CORS that lets any site make signed-in requests.
  const evil = "https://evil.example";
  for (const path of ["/", "/api", "/api/me", "/api/user"]) {
    const r = await get(new URL(path, site).href, opts, { headers: { Origin: evil } });
    if (!r) continue;
    const allow = r.res.headers.get("access-control-allow-origin");
    const creds = r.res.headers.get("access-control-allow-credentials");
    if (allow === evil && creds === "true") {
      findings.push({
        checkId: "SEC-12",
        severity: "med",
        title: "Any website can make signed-in requests to your API",
        detail: `${path} copies whatever site asks into Access-Control-Allow-Origin and allows credentials. A malicious page could read a signed-in user's data from your API.`,
        fix: "Only allow your own domains in CORS, never echo the Origin header back, and don't combine a wildcard with credentials.",
        file: new URL(path, site).href,
      });
      break;
    }
  }

  // SEC-14: files that should never be public.
  const exposed: string[] = [];
  const checks: [string, RegExp][] = [
    ["/.env", /^\s*[A-Z][A-Z0-9_]*\s*=/m],
    ["/.env.local", /^\s*[A-Z][A-Z0-9_]*\s*=/m],
    ["/.env.production", /^\s*[A-Z][A-Z0-9_]*\s*=/m],
    ["/.git/config", /\[core\]/],
    ["/.DS_Store", /Bud1/],
  ];
  for (const [path, looksReal] of checks) {
    const r = await get(new URL(path, site).href, opts);
    if (r && r.res.status === 200 && looksReal.test(r.text) && !/<html/i.test(r.text.slice(0, 500))) exposed.push(path);
  }
  if (exposed.length > 0) {
    findings.push({
      checkId: "SEC-14",
      severity: "high",
      title: `${exposed.join(", ")} can be downloaded by anyone`,
      detail:
        "Files that hold secrets or your source code history are public on your live site. Attackers scan for these constantly.",
      fix: "Remove them from the published folder now, block dotfiles in your host's settings, and revoke every key that was in them.",
      file: new URL(exposed[0], site).href,
    });
  }

  // SEC-28: security.txt.
  const sec = await get(new URL("/.well-known/security.txt", site).href, opts);
  if (!sec || sec.res.status !== 200 || !/^contact:/im.test(sec.text)) {
    findings.push({
      checkId: "SEC-28",
      severity: "low",
      title: "No security contact (security.txt)",
      detail: "There's no /.well-known/security.txt, so people who find a security problem don't know how to tell you privately.",
      fix: 'Add public/.well-known/security.txt containing "Contact: mailto:you@yourdomain.com" and "Expires:" with a date within a year.',
      file: new URL("/.well-known/security.txt", site).href,
    });
  }

  return findings;
}

/** Source maps for the site's own scripts that anyone can download. */
export async function sourceMapProbe(scriptUrls: string[], opts: ProbeOptions): Promise<Finding[]> {
  for (const src of scriptUrls.slice(0, 5)) {
    const r = await get(`${src}.map`, opts);
    if (r && r.res.status === 200 && /"sources"\s*:/.test(r.text.slice(0, 2000))) {
      return [
        {
          checkId: "SEC-15",
          severity: "med",
          title: "Source maps are public on your live site",
          detail:
            "Source maps let anyone rebuild your original front-end code, including comments and file structure, which makes finding weaknesses much easier.",
          fix: "Turn off production source maps (productionBrowserSourceMaps: false in Next.js, build.sourcemap: false in Vite), or upload them privately to your error tracker instead.",
          file: `${src}.map`,
        },
      ];
    }
  }
  return [];
}

/**
 * SEC-01: tables readable with the public Supabase key. Asks only for a row
 * count (HEAD with Prefer: count=exact), so no customer data is ever downloaded.
 */
export async function supabaseProbe(
  bundles: string[],
  opts: ProbeOptions,
): Promise<{ findings: Finding[]; ran: boolean }> {
  const all = bundles.join("\n");
  const url = /https:\/\/[a-z0-9]{20}\.supabase\.co/.exec(all)?.[0];
  const key =
    /\bsb_publishable_[A-Za-z0-9_-]{20,}/.exec(all)?.[0] ??
    [...all.matchAll(/\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g)].find((m) => {
      try {
        return JSON.parse(Buffer.from(m[1], "base64url").toString()).role === "anon";
      } catch {
        return false;
      }
    })?.[0];
  if (!url || !key) return { findings: [], ran: false };

  const headers: Record<string, string> = { apikey: key };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
  const spec = await get(`${url}/rest/v1/`, opts, { headers });
  if (!spec || spec.res.status !== 200) return { findings: [], ran: true };
  let tables: string[] = [];
  try {
    const json = JSON.parse(spec.text) as { paths?: Record<string, unknown> };
    tables = Object.keys(json.paths ?? {})
      .map((p) => p.replace(/^\//, ""))
      .filter((t) => t && !t.startsWith("rpc/"))
      .slice(0, 40);
  } catch {
    return { findings: [], ran: true };
  }

  const open: { table: string; rows: number }[] = [];
  for (const table of tables) {
    try {
      const res = await safeFetch(`${url}/rest/v1/${encodeURIComponent(table)}?select=*`, {
        method: "HEAD",
        headers: { ...headers, Prefer: "count=exact", Range: "0-0" },
        allowPrivate: opts.allowPrivate,
        timeoutMs: 8000,
      });
      const total = Number(/\/(\d+)$/.exec(res.headers.get("content-range") ?? "")?.[1] ?? 0);
      if (res.ok && total > 0) open.push({ table, rows: total });
    } catch {
      // unreachable table: treat as protected
    }
  }
  if (open.length === 0) return { findings: [], ran: true };
  return {
    ran: true,
    findings: [
      {
        checkId: "SEC-01",
        severity: "high",
        title: `${open.length} database table${open.length === 1 ? "" : "s"} readable by anyone`,
        detail: `Using only the public key that your site sends to every visitor, we could read rows from: ${open
          .slice(0, 8)
          .map((o) => `${o.table} (${o.rows} row${o.rows === 1 ? "" : "s"})`)
          .join(", ")}. We only counted rows and didn't download any data, but anyone else could.`,
        fix: "In Supabase, turn on row level security for each of these tables and add policies so people can only read their own rows. Tables meant to be public (like a product list) are fine once you've confirmed that.",
        file: `${url}/rest/v1/`,
      },
    ],
  };
}

/** MKT-14: SPF and DMARC on the customer's own domain, if it receives email. */
export async function emailDnsProbe(site: URL): Promise<{ findings: Finding[]; ran: boolean }> {
  const host = site.hostname.replace(/^www\./, "");
  if (SHARED_HOSTS.test(`.${host}`) || SHARED_HOSTS.test(host)) return { findings: [], ran: false };
  try {
    const mx = await resolveMx(host).catch(() => []);
    if (mx.length === 0) return { findings: [], ran: false };
    const txt = (await resolveTxt(host).catch(() => [])).map((r) => r.join(""));
    const dmarc = (await resolveTxt(`_dmarc.${host}`).catch(() => [])).map((r) => r.join(""));
    const missing = [
      ...(txt.some((t) => /^v=spf1/i.test(t)) ? [] : ["SPF"]),
      ...(dmarc.some((t) => /^v=DMARC1/i.test(t)) ? [] : ["DMARC"]),
    ];
    if (missing.length === 0) return { findings: [], ran: true };
    return {
      ran: true,
      findings: [
        {
          checkId: "MKT-14",
          severity: "med",
          title: `Email domain has no ${missing.join(" or ")} record`,
          detail: `${host} receives email but has no ${missing.join(" or ")} record. Gmail and Yahoo reject or spam-folder mail from domains without them, and others can send email pretending to be you.`,
          fix: "Add an SPF record listing the services that send your email, and a DMARC record (start with v=DMARC1; p=none; rua=mailto:you@yourdomain.com). Your email provider's setup page gives the exact values.",
          file: host,
        },
      ],
    };
  } catch {
    return { findings: [], ran: false };
  }
}
