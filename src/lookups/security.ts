import { resolveTxt as dnsResolveTxt } from "node:dns/promises";
import { connect } from "node:tls";
import type { Finding } from "@/scanner/types";

// Security lookups against public records: email spoofing protection (DNS),
// the site's certificate and domain registration, and the npm registry for
// packages that don't exist, look like popular ones, or are abandoned.

// Tiny packages that are finished rather than abandoned: they do one small
// thing and haven't needed changes in years.
const FINISHED = new Set(["server-only", "client-only", "escape-html", "object-assign", "inherits", "safe-buffer", "is-number", "isarray"]);

export const SECURITY_LOOKUP_IDS = ["ABU-07", "HST-07", "HST-08", "SUP-03", "SUP-12"];

export type SecurityLookupDeps = {
  fetch?: typeof fetch;
  resolveTxt?: (host: string) => Promise<string[][]>;
  certExpiry?: (host: string) => Promise<Date | null>;
  now?: Date;
};

const POPULAR = [
  "react", "react-dom", "next", "vue", "svelte", "express", "axios", "lodash", "zod", "stripe", "openai", "@supabase/supabase-js",
  "firebase", "tailwindcss", "typescript", "dotenv", "prisma", "@prisma/client", "mongoose", "jsonwebtoken", "bcrypt", "bcryptjs",
  "nodemailer", "resend", "uuid", "dayjs", "moment", "date-fns", "chalk", "commander", "cors", "helmet", "multer", "sharp", "jose",
  "react-router-dom", "redux", "@tanstack/react-query", "framer-motion", "lucide-react", "clsx", "classnames", "socket.io",
  "pg", "mysql2", "redis", "ioredis", "graphql", "vite", "webpack", "eslint", "prettier", "jest", "vitest", "playwright",
];

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
    {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // Swapped neighbouring letters count as one edit.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
    }
  return dp[a.length][b.length];
}

export function lookalikeOf(name: string): string | undefined {
  if (POPULAR.includes(name)) return undefined;
  const scope = /^@([^/]+)\//.exec(name)?.[1];
  const bare = name.replace(/^@[^/]+\//, "");
  return POPULAR.find((p) => {
    const pb = p.replace(/^@[^/]+\//, "");
    // A package under the project's own scope is official (@stripe/stripe-js).
    if (scope && (scope === pb || scope === pb.replace(/-?js$/, ""))) return false;
    return pb.length >= 4 && (distance(bare, pb) === 1 || bare === `${pb}-js` || bare === `${pb}js` || bare === `node-${pb}`) && bare !== pb;
  });
}

async function defaultCertExpiry(host: string): Promise<Date | null> {
  return new Promise((resolve) => {
    const socket = connect({ host, port: 443, servername: host, timeout: 8000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(cert?.valid_to ? new Date(cert.valid_to) : null);
    });
    socket.on("error", () => resolve(null));
    socket.on("timeout", () => {
      socket.destroy();
      resolve(null);
    });
  });
}

export async function runSecurityLookups(
  input: { domains: string[]; packages: string[] },
  deps: SecurityLookupDeps = {},
): Promise<{ findings: Finding[]; ran: string[] }> {
  const f = deps.fetch ?? fetch;
  const resolveTxt = deps.resolveTxt ?? dnsResolveTxt;
  const certExpiry = deps.certExpiry ?? defaultCertExpiry;
  const now = deps.now ?? new Date();
  const findings: Finding[] = [];
  const ran = new Set<string>();
  const days = (d: Date) => Math.round((d.getTime() - now.getTime()) / 86_400_000);
  const domain = input.domains[0];

  if (domain) {
    // ABU-07: SPF and DMARC.
    try {
      const [txt, dmarc] = await Promise.all([
        resolveTxt(domain).catch(() => [] as string[][]),
        resolveTxt(`_dmarc.${domain}`).catch(() => [] as string[][]),
      ]);
      ran.add("ABU-07");
      const spf = txt.map((r) => r.join("")).find((r) => /^v=spf1/i.test(r));
      const dm = dmarc.map((r) => r.join("")).find((r) => /^v=DMARC1/i.test(r));
      const missing = [!spf && "SPF", !dm && "DMARC"].filter(Boolean) as string[];
      const weak = dm && /;\s*p=none/i.test(dm) ? "DMARC is set to p=none, which only reports and blocks nothing" : null;
      if (missing.length || weak) {
        findings.push({
          checkId: "ABU-07",
          severity: missing.length ? "med" : "low",
          title: missing.length ? `Your domain is missing ${missing.join(" and ")}` : "Your domain's email protection only reports",
          detail: `${missing.length ? `${domain} has no ${missing.join(" or ")} record, so anyone can send email that appears to come from you.` : `${weak}.`} Spoofed emails from your domain are used to phish your users.`,
          fix: "Add an SPF record listing your email providers, set up DKIM with each one, and add a DMARC record (start with p=quarantine).",
          file: domain,
          evidence: dm ?? spf ?? "no records",
        });
      }
    } catch {
      // DNS unavailable: not run
    }
    // HST-07: certificate expiry.
    const exp = await certExpiry(domain).catch(() => null);
    if (exp) {
      ran.add("HST-07");
      if (days(exp) <= 14) {
        findings.push({ checkId: "HST-07", severity: days(exp) <= 3 ? "high" : "med", title: days(exp) < 0 ? "Your SSL certificate has expired" : `Your SSL certificate expires in ${days(exp)} days`, detail: `The certificate for ${domain} ${days(exp) < 0 ? "expired" : "expires"} on ${exp.toISOString().slice(0, 10)}. Browsers will show a full-page warning and most visitors will leave.`, fix: "Check auto-renewal with your host (Vercel and Netlify renew automatically when DNS points at them) or renew it now.", file: domain });
      }
    }
    // HST-08: domain registration expiry (RDAP).
    try {
      const apex = domain.split(".").slice(-2).join(".");
      const res = await f(`https://rdap.org/domain/${apex}`, { signal: AbortSignal.timeout(10_000), headers: { Accept: "application/rdap+json" } });
      if (res.ok) {
        const data = (await res.json()) as { events?: { eventAction: string; eventDate: string }[] };
        const exp = data.events?.find((e) => e.eventAction === "expiration")?.eventDate;
        if (exp) {
          ran.add("HST-08");
          const d = new Date(exp);
          if (days(d) <= 30) {
            findings.push({ checkId: "HST-08", severity: days(d) <= 7 ? "high" : "med", title: `Your domain ${apex} expires in ${Math.max(0, days(d))} days`, detail: `The registration runs out on ${exp.slice(0, 10)}. If it lapses, your site and email stop, and someone else can buy the domain.`, fix: "Turn on auto-renew with your registrar and check the payment card is current.", file: apex });
          }
        }
      }
    } catch {
      // not run
    }
  }

  // SUP-03 and SUP-12: the npm registry.
  const names = [...new Set(input.packages)].filter((n) => /^(@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/.test(n)).slice(0, 120);
  if (names.length) {
    const missing: string[] = [];
    const lookalikes: string[] = [];
    const stale: string[] = [];
    let reached = 0;
    await Promise.all(
      names.map(async (name) => {
        try {
          const res = await f(`https://registry.npmjs.org/${name.replace("/", "%2f")}`, {
            headers: { Accept: "application/vnd.npm.install-v1+json" },
            signal: AbortSignal.timeout(10_000),
          });
          reached++;
          if (res.status === 404) {
            missing.push(name);
            return;
          }
          if (!res.ok) return;
          const data = (await res.json()) as { modified?: string };
          if (data.modified && days(new Date(data.modified)) < -3 * 365 && !FINISHED.has(name)) stale.push(name);
          const like = lookalikeOf(name);
          if (like) lookalikes.push(`${name} (looks like ${like})`);
        } catch {
          // ignore
        }
      }),
    );
    if (reached) {
      ran.add("SUP-03");
      ran.add("SUP-12");
      if (missing.length || lookalikes.length) {
        findings.push({
          checkId: "SUP-03",
          severity: "high",
          title: missing.length ? `${missing.length} package${missing.length === 1 ? "" : "s"} that don't exist` : "Package names that look like popular ones",
          detail: `${missing.length ? `${missing.join(", ")} ${missing.length === 1 ? "isn't" : "aren't"} on npm. AI tools sometimes invent package names, and attackers register them with malware. ` : ""}${lookalikes.length ? `${lookalikes.join(", ")}: one letter off a popular package, a common trick to get malware installed.` : ""}`,
          fix: "Check each name on npmjs.com. Remove or replace anything you didn't mean to install, then rotate keys if a bad package was ever installed.",
          file: "package.json",
          evidence: missing[0] ?? lookalikes[0],
        });
      }
      if (stale.length) {
        findings.push({ checkId: "SUP-12", severity: "low", title: `${stale.length} package${stale.length === 1 ? "" : "s"} not updated in over 3 years`, detail: `${stale.slice(0, 6).join(", ")}${stale.length > 6 ? " and more" : ""} ${stale.length === 1 ? "looks" : "look"} abandoned, so security problems in them won't be fixed.`, fix: "Replace them with maintained alternatives where you can.", file: "package.json", evidence: stale[0] });
      }
    }
  }
  return { findings, ran: [...ran] };
}
