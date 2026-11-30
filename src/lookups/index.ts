import { resolveCname as dnsResolveCname } from "node:dns/promises";
import type { AppProfile } from "@/coverage/profile";
import { hostIsPublic } from "@/lib/url-safety";
import type { Finding, RepoContext } from "@/scanner/types";
import { toCatalogFindings, toCatalogIds } from "@/lib/catalog";

// Checks against public records and listings: dangling DNS records that allow
// subdomain takeover, the ICO register of fee payers, and the app's App Store
// and Google Play listings. Each check only counts as run when it could
// actually look something up.

export type Identifiers = {
  /** Domains the app lives on (from the live site or the code). */
  domains: string[];
  iosBundleId?: string;
  androidPackage?: string;
  /** ICO registration numbers shown on the site or in the code. */
  icoRefs: string[];
  /** iOS Info.plist says whether the app uses non-exempt encryption. */
  encryptionDeclared?: boolean;
  ios: boolean;
};

export type LookupDeps = {
  fetch?: typeof fetch;
  resolveCname?: (host: string) => Promise<string[]>;
  /** Allow private addresses (tests only). */
  allowPrivate?: boolean;
};

export type LookupResult = { findings: Finding[]; ran: string[] };

export const LOOKUP_IDS = ["SEC-31", "PRV-18", "APP-03", "APP-15", "APP-18", "APP-19", "APP-21", "APP-23"];

const ICO_REF = /\b(Z[A-Z]\d{6}|Z\d{7})\b/g;
const SUBDOMAINS = ["www", "app", "api", "docs", "blog", "status", "help", "support", "staging", "dev", "beta", "shop", "admin", "dashboard", "cdn", "assets", "go", "mail", "landing", "preview", "demo"];

/** Services where a CNAME to a deleted resource can be claimed by someone else, with the text they show. */
const TAKEOVER: { host: RegExp; service: string; fingerprint: RegExp }[] = [
  { host: /\.github\.io$/, service: "GitHub Pages", fingerprint: /There isn't a GitHub Pages site here/i },
  { host: /\.herokuapp\.com$|\.herokudns\.com$/, service: "Heroku", fingerprint: /No such app|herokucdn\.com\/error-pages\/no-such-app/i },
  { host: /\.s3[.-][a-z0-9-]*\.?amazonaws\.com$|\.s3\.amazonaws\.com$|\.s3-website/, service: "Amazon S3", fingerprint: /NoSuchBucket|The specified bucket does not exist/i },
  { host: /\.cloudfront\.net$/, service: "CloudFront", fingerprint: /The request could not be satisfied[\s\S]*Bad request|ERROR: The request could not be satisfied/i },
  { host: /\.azurewebsites\.net$|\.cloudapp\.net$|\.trafficmanager\.net$|\.blob\.core\.windows\.net$/, service: "Azure", fingerprint: /404 Web Site not found|The resource you are looking for has been removed|BlobNotFound|ResourceNotFound/i },
  { host: /\.netlify\.app$|\.netlify\.com$/, service: "Netlify", fingerprint: /Not Found - Request ID|Site not found/i },
  { host: /\.vercel\.app$|cname\.vercel-dns\.com$/, service: "Vercel", fingerprint: /DEPLOYMENT_NOT_FOUND|The deployment could not be found/i },
  { host: /\.surge\.sh$/, service: "Surge", fingerprint: /project not found/i },
  { host: /\.ghost\.io$/, service: "Ghost", fingerprint: /Domain error|The thing you were looking for is no longer here/i },
  { host: /\.bitbucket\.io$/, service: "Bitbucket", fingerprint: /Repository not found/i },
  { host: /\.readme\.io$/, service: "ReadMe", fingerprint: /Project doesnt exist|Project does not exist/i },
  { host: /\.zendesk\.com$/, service: "Zendesk", fingerprint: /Help Center Closed|this help center no longer exists/i },
  { host: /\.myshopify\.com$/, service: "Shopify", fingerprint: /Sorry, this shop is currently unavailable|Only one step left/i },
  { host: /\.fly\.dev$/, service: "Fly.io", fingerprint: /404 Not Found[\s\S]{0,200}fly/i },
  { host: /\.webflow\.io$|proxy-ssl\.webflow\.com$/, service: "Webflow", fingerprint: /The page you are looking for doesn't exist or has been moved/i },
  { host: /\.pages\.dev$/, service: "Cloudflare Pages", fingerprint: /could not be found|Project not found/i },
];

/** Reads app identifiers and registration numbers from the code (and live text). */
export function identifiersFrom(ctx: RepoContext, extraText = "", siteUrl?: string): Identifiers {
  const file = (re: RegExp) => ctx.files.find((f) => re.test(f.path));
  const appJson = file(/(^|\/)app\.json$/);
  let expo: { ios?: { bundleIdentifier?: string; infoPlist?: Record<string, unknown>; config?: { usesNonExemptEncryption?: boolean } }; android?: { package?: string } } | undefined;
  try {
    expo = appJson ? JSON.parse(appJson.content).expo : undefined;
  } catch {
    expo = undefined;
  }
  const capacitor = file(/(^|\/)capacitor\.config\.(json|ts)$/)?.content.match(/appId["']?\s*:\s*["']([\w.]+)["']/)?.[1];
  const gradle = ctx.files.find((f) => /build\.gradle(\.kts)?$/.test(f.path))?.content.match(/applicationId\s*=?\s*["']([\w.]+)["']/)?.[1];
  const plist = ctx.files.find((f) => /Info\.plist$/.test(f.path));
  const plistId = plist?.content.match(/<key>CFBundleIdentifier<\/key>\s*<string>([\w.]+)<\/string>/)?.[1];
  const encryption =
    expo?.ios?.config?.usesNonExemptEncryption !== undefined ||
    expo?.ios?.infoPlist?.ITSAppUsesNonExemptEncryption !== undefined ||
    Boolean(plist && /ITSAppUsesNonExemptEncryption/.test(plist.content));
  const ios = Boolean(expo?.ios || plist || capacitor || ctx.allPaths.some((p) => /(^|\/)ios\//.test(p)));

  const text = [...ctx.files.filter((f) => /\.(tsx?|jsx?|html?|mdx?|vue|svelte|astro)$/.test(f.path)).map((f) => f.content), extraText].join("\n");
  const icoRefs = [...new Set([...text.matchAll(ICO_REF)].map((m) => m[1]))]
    // Example numbers like Z1234567 in docs or templates aren't real registrations.
    .filter((r) => !/1234567|0000000|9999999/.test(r))
    .filter((r) => /ico|registration|data protection|registered/i.test(text.slice(Math.max(0, text.indexOf(r) - 200), text.indexOf(r))));

  const domains = new Set<string>();
  if (siteUrl) {
    try {
      domains.add(new URL(siteUrl).hostname.replace(/^www\./, ""));
    } catch {
      // ignore
    }
  }
  const envUrl = ctx.files
    .filter((f) => /\.env\.example$|\.env\.sample$|package\.json$/.test(f.path))
    .map((f) => f.content.match(/(SITE_URL|APP_URL|PUBLIC_URL|BASE_URL|homepage)["']?\s*[:=]\s*["']?(https:\/\/[^\s"']+)/)?.[2])
    .find(Boolean);
  if (envUrl) {
    try {
      const h = new URL(envUrl).hostname;
      if (!/localhost|example\.(com|org)|vercel\.app$|netlify\.app$/.test(h)) domains.add(h.replace(/^www\./, ""));
    } catch {
      // ignore
    }
  }
  return {
    domains: [...domains],
    iosBundleId: expo?.ios?.bundleIdentifier ?? plistId ?? capacitor,
    androidPackage: expo?.android?.package ?? gradle ?? capacitor,
    icoRefs,
    encryptionDeclared: encryption,
    ios,
  };
}

async function getText(f: typeof fetch, url: string, allowPrivate: boolean): Promise<{ status: number; text: string } | null> {
  try {
    const host = new URL(url).hostname;
    if (!(await hostIsPublic(host, allowPrivate))) return null;
    const res = await f(url, { redirect: "follow", signal: AbortSignal.timeout(10_000), headers: { "User-Agent": "BreachFlag-Scanner/1.0", "Accept-Language": "en-GB,en" } });
    const text = (await res.text()).slice(0, 400_000);
    return { status: res.status, text };
  } catch {
    return null;
  }
}

export async function runLookups(ids: Identifiers, profile: AppProfile, deps: LookupDeps = {}): Promise<LookupResult> {
  const f = deps.fetch ?? fetch;
  const resolveCname = deps.resolveCname ?? dnsResolveCname;
  const allowPrivate = Boolean(deps.allowPrivate);
  const findings: Finding[] = [];
  const ran = new Set<string>();

  // SEC-31: subdomains pointing at services that no longer exist.
  if (ids.domains.length) {
    ran.add("SEC-31");
    const dangling: string[] = [];
    for (const domain of ids.domains.slice(0, 2)) {
      await Promise.all(
        SUBDOMAINS.map(async (sub) => {
          const host = `${sub}.${domain}`;
          const targets = await resolveCname(host).catch(() => [] as string[]);
          for (const target of targets) {
            const svc = TAKEOVER.find((t) => t.host.test(target.toLowerCase()));
            if (!svc) continue;
            const page = await getText(f, `https://${host}/`, allowPrivate) ?? await getText(f, `http://${host}/`, allowPrivate);
            if (page && svc.fingerprint.test(page.text)) dangling.push(`${host} → ${target} (${svc.service})`);
          }
        }),
      );
    }
    if (dangling.length) {
      findings.push({
        checkId: "SEC-31",
        severity: "high",
        title: `${dangling.length} subdomain${dangling.length === 1 ? "" : "s"} can be taken over`,
        detail: `${dangling.join("; ")}. The DNS record points at a service that no longer exists, so anyone could claim it and serve their own pages (or steal cookies) on your domain.`,
        fix: "Delete the DNS record, or recreate the resource it points to.",
        evidence: dangling[0],
        file: ids.domains[0],
      });
    }
  }

  // PRV-18: ICO registration shown on the site still on the register.
  for (const ref of ids.icoRefs.slice(0, 2)) {
    const page = await getText(f, `https://ico.org.uk/ESDWebPages/Entry/${ref}`, false);
    if (!page) continue;
    ran.add("PRV-18");
    const expires = page.text.match(/Registration expires\s*(?:<[^>]+>\s*)*([0-9]{1,2} [A-Z][a-z]+ [0-9]{4})/)?.[1];
    const notFound = page.status === 404 || !/Registration reference/i.test(page.text);
    const lapsed = expires ? new Date(expires).getTime() < Date.now() : false;
    if (notFound || lapsed) {
      findings.push({
        checkId: "PRV-18",
        severity: "high",
        title: notFound ? `ICO registration ${ref} isn't on the register` : `ICO registration ${ref} expired on ${expires}`,
        detail: "UK businesses that handle personal data must pay the ICO data protection fee each year. Not paying can mean a fine of up to £4,350.",
        fix: "Renew or register at ico.org.uk/fee (most small businesses pay £52 a year), and update the number on your site.",
        evidence: ref,
      });
    }
  }

  // App Store listing.
  if (ids.ios) {
    ran.add("APP-23");
    if (!ids.encryptionDeclared) {
      findings.push({
        checkId: "APP-23",
        severity: "low",
        title: "Encryption export answer not declared",
        detail: "iPhone apps must state whether they use non-exempt encryption. Leaving it out means answering by hand on every upload, and a wrong answer breaks US export rules.",
        fix: "Set ITSAppUsesNonExemptEncryption to false in Info.plist (or ios.config.usesNonExemptEncryption in Expo) if you only use standard HTTPS.",
        file: "app.json",
      });
    }
  }
  if (ids.iosBundleId) {
    const res = await getText(f, `https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(ids.iosBundleId)}&country=gb`, false);
    let app: { trackContentRating?: string; contentAdvisoryRating?: string; description?: string; sellerName?: string; sellerUrl?: string; trackName?: string } | undefined;
    try {
      app = res ? (JSON.parse(res.text).results?.[0] as typeof app) : undefined;
    } catch {
      app = undefined;
    }
    if (app) {
      for (const id of ["APP-15", "APP-18", "APP-19", "APP-21"]) ran.add(id);
      const rating = app.trackContentRating ?? app.contentAdvisoryRating ?? "";
      const age = Number(rating.replace(/\D/g, "")) || 0;
      if ((profile.ugc || profile.chatbot) && age < 12) {
        findings.push({ checkId: "APP-15", severity: "med", title: `App Store age rating ${rating} looks too low`, detail: "Apps with user chat, posts or open-ended AI chat usually need a higher age rating. Apple can reject or remove apps with wrong age rating answers.", fix: "Update the age rating questionnaire in App Store Connect to reflect user content and AI chat.", evidence: rating });
      }
      const brands = (app.description ?? "").match(/\b(ChatGPT|OpenAI|Instagram|TikTok|WhatsApp|Snapchat|Facebook|YouTube|Netflix|Spotify|Canva|Notion|Duolingo|Tinder)\b/g);
      const words = (app.description ?? "").toLowerCase().split(/\W+/).filter((w) => w.length > 4);
      const counts = new Map<string, number>();
      for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1);
      const stuffed = [...counts.entries()].find(([, n]) => words.length > 50 && n / words.length > 0.06);
      if (brands?.length || stuffed) {
        findings.push({ checkId: "APP-18", severity: "med", title: "App Store listing may break listing rules", detail: brands?.length ? `The description mentions ${[...new Set(brands)].join(", ")}. Using other brands' names in your listing breaks Apple's rules and trade mark law.` : `The word "${stuffed![0]}" is repeated heavily, which Apple treats as keyword stuffing.`, fix: "Describe your own app's features in plain language and remove other brands' names.", evidence: brands?.[0] ?? stuffed?.[0] });
      }
      if (profile.sectors.some((s) => ["health", "finance", "credit", "crypto", "payments-money"].includes(s)) && app.sellerName && !/\b(ltd|limited|llc|inc|gmbh|plc|llp|corp|co\.|s\.a\.|b\.v\.|pty)\b/i.test(app.sellerName)) {
        findings.push({ checkId: "APP-19", severity: "med", title: "Regulated app published by an individual", detail: `The app is published as "${app.sellerName}". Apple requires health, finance and similar regulated apps to be published by an organisation, not an individual account.`, fix: "Move the app to an organisation developer account (you'll need a company or D-U-N-S number).", evidence: app.sellerName });
      }
      if (app.sellerUrl) {
        const site = await getText(f, app.sellerUrl, allowPrivate);
        if (!site || site.status >= 400) {
          findings.push({ checkId: "APP-21", severity: "med", title: "Support or website link on the App Store is broken", detail: `${app.sellerUrl} didn't load. Apple requires a working support link and rejects updates when it's broken.`, fix: "Fix the page or update the link in App Store Connect.", evidence: app.sellerUrl });
        }
      }
    }
  }

  // Google Play data safety.
  if (ids.androidPackage) {
    const page = await getText(f, `https://play.google.com/store/apps/datasafety?id=${encodeURIComponent(ids.androidPackage)}&hl=en_GB`, false);
    if (page && page.status === 200 && /data safety/i.test(page.text)) {
      ran.add("APP-03");
      const saysNothing = /No data collected/i.test(page.text) && /No data shared/i.test(page.text);
      if (saysNothing && (profile.accounts || profile.payments || profile.ai)) {
        findings.push({ checkId: "APP-03", severity: "high", title: "Google Play says the app collects no data", detail: "Your Play listing's Data safety section says no data is collected or shared, but the app has accounts, payments or AI features that do collect data. Google removes apps with inaccurate Data safety forms.", fix: "Update the Data safety form in Play Console to list what the app and its SDKs collect and share.", evidence: ids.androidPackage });
      }
    }
  }

  return { findings: toCatalogFindings(findings), ran: toCatalogIds(ran) };
}
