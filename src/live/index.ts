import { chromium } from "playwright";
import { secretsCheck } from "@/scanner/checks/secrets";
import type { Finding, RepoContext } from "@/scanner/types";
import { emailDnsProbe, headerAndFileProbes, sourceMapProbe, supabaseProbe, type ProbeOptions } from "./probes";
import { newSafeContext, probeInteractions, visitAfterReject, visitPage, type Visit } from "./visit";
import { legalTextCheck } from "@/scanner/checks/legal-text";
import { billingFlowsCheck } from "@/scanner/checks/billing-flows";
import { detectProfile, type AppProfile } from "@/coverage/profile";
import { HOST_VENDORS, OVERLAY_HOSTS, TRACKING_COOKIES, vendorFor, type HostVendor } from "./vendors";

import { LIVE_CHECK_IDS, LIVE_TEXT_IDS } from "./ids";
import { toCatalogFindings, toCatalogIds } from "@/lib/catalog";

export { CLEARABLE_BY_LIVE, LIVE_CHECK_IDS } from "./ids";

export type LiveResult = {
  findings: Finding[];
  checksRun: number;
  pages: string[];
  /** IDs the live site passed, used to drop matching code-only findings. */
  passed: string[];
  /** IDs the live check actually evaluated. */
  ran: string[];
  /** What the live pages say the app does, merged with the code's profile. */
  profile?: AppProfile;
  /** Visible text of the pages visited (capped), for lookups. */
  text?: string;
};

export type LiveOptions = ProbeOptions & {
  executablePath?: string;
  /** Called as each stage starts, for the live progress list. */
  onStep?: (label: string) => void;
};

const AXE_MAP: Record<string, { id: string; title: (n: number) => string; fix: string }> = {
  "image-alt": { id: "ACC-01", title: (n) => `${n} image${n === 1 ? "" : "s"} on your live site with no alt text`, fix: "Add alt text that describes each image, or alt=\"\" if it's decorative." },
  "input-image-alt": { id: "ACC-01", title: (n) => `${n} image button${n === 1 ? "" : "s"} with no alt text`, fix: "Add alt text describing what the button does." },
  "svg-img-alt": { id: "ACC-01", title: (n) => `${n} icon${n === 1 ? "" : "s"} with no text alternative`, fix: "Give meaningful icons an aria-label or <title>, or aria-hidden=\"true\" if decorative." },
  label: { id: "ACC-02", title: (n) => `${n} form field${n === 1 ? "" : "s"} with no label on your live site`, fix: "Link a visible <label> to each field, or add an aria-label." },
  "select-name": { id: "ACC-02", title: (n) => `${n} dropdown${n === 1 ? "" : "s"} with no label`, fix: "Link a visible <label> to each dropdown." },
  "button-name": { id: "ACC-03", title: (n) => `${n} button${n === 1 ? "" : "s"} with no accessible name`, fix: "Add visible text or an aria-label to each button." },
  "link-name": { id: "ACC-03", title: (n) => `${n} link${n === 1 ? "" : "s"} with no accessible name`, fix: "Add text or an aria-label to each link, especially icon links." },
  "color-contrast": { id: "ACC-06", title: (n) => `${n} piece${n === 1 ? "" : "s"} of text with too little contrast`, fix: "Darken the text or lighten the background until contrast is at least 4.5 to 1 (3 to 1 for large text). Browser dev tools show the ratio." },
  "html-has-lang": { id: "ACC-10", title: () => "Page language not set on your live site", fix: "Add lang=\"en\" (or your language) to the <html> tag." },
  "document-title": { id: "ACC-10", title: () => "Page has no title", fix: "Give every page a descriptive <title>." },
  "landmark-one-main": { id: "ACC-10", title: () => "No main landmark", fix: "Wrap the main content in a <main> element." },
  "page-has-heading-one": { id: "ACC-10", title: () => "No main heading", fix: "Give each page one <h1> describing it." },
  "meta-viewport": { id: "ACC-11", title: () => "Zooming is blocked on phones", fix: "Remove user-scalable=no and maximum-scale from the viewport meta tag." },
  "target-size": { id: "ACC-15", title: (n) => `${n} tap target${n === 1 ? "" : "s"} too small`, fix: "Make buttons and links at least 24 by 24 pixels, or space them out." },
};

const STATIC_CDN = /(^|\.)(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|unpkg\.com|code\.jquery\.com|stackpath\.bootstrapcdn\.com|maxcdn\.bootstrapcdn\.com|cdn\.tailwindcss\.com)$/;
const URGENCY_TEXT =
  /\b(\d+\s+(people|others|users) (are )?(viewing|looking at|watching) (this|now)|only \d+ (left|remaining)( in stock)?|(offer|deal|sale|price) ends in \d|selling fast)\b/i;
const NO_REFUNDS = /\b(no refunds?( will be (given|issued|made))?|all sales are final|non-?refundable (in all|under any)|we do not (offer|give|provide) refunds)\b/i;
const PLACEHOLDER = /\[(company|your|insert|name|date|address|email|website|business)[^\]]{0,30}\]|lorem ipsum|your company name|\{\{\s*\w+\s*\}\}|example@example\.com|\bACME (Inc|Ltd)\b/i;
const COMPLIANCE_CLAIM = /\b(gdpr[- ]certified|hipaa[- ]compliant|soc ?2 (type (i|ii|1|2) )?(compliant|certified)|iso ?27001[- ]certified|fca[- ]approved|pci[- ]certified)\b/i;
const SECURITY_CLAIM = /\b(bank[- ]grade|military[- ]grade) (security|encryption)\b/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const POSTAL = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}|\d{5}(-\d{4})?)\b|\b\d+\s+\w+\s+(street|st|road|rd|avenue|ave|lane|way|drive|court|place)\b/i;

function hostOf(u: string): string {
  try {
    return new URL(u).hostname;
  } catch {
    return "";
  }
}

function vendorsIn(urls: string[], kinds: HostVendor["kind"][]): HostVendor[] {
  const seen = new Map<string, HostVendor>();
  for (const u of urls) {
    const v = vendorFor(hostOf(u));
    if (v && kinds.includes(v.kind)) seen.set(v.name, v);
  }
  // Tag Manager alone just loads a container; count it only with real tags.
  if (seen.size > 1) seen.delete("Google Tag Manager");
  return [...seen.values()];
}

function findLink(visit: Visit, re: RegExp): string | undefined {
  return visit.links.find((l) => re.test(l.text) || re.test(new URL(l.href, visit.url).pathname))?.href;
}

export async function runLiveCheck(siteUrl: string, opts: LiveOptions = {}): Promise<LiveResult> {
  const site = new URL(siteUrl);
  const findings: Finding[] = [];
  const passed: string[] = [];
  const pages: string[] = [];

  const browser = await chromium.launch({ executablePath: opts.executablePath, headless: true });
  try {
    const context = await newSafeContext(browser, opts.allowPrivate);
    const step = (label: string) => {
      try {
        opts.onStep?.(label);
      } catch {
        // ignore
      }
    };
    step(`Visiting ${site.host}`);
    const home = await visitPage(context, site.href);
    pages.push(site.href);
    if (!home.ok) {
      return {
        findings: [
          {
            checkId: "SEC-09",
            severity: "low",
            title: "We couldn't load your live site",
            detail: `${site.href} didn't load in a browser within 25 seconds, so we skipped the live site checks this time.`,
            fix: "Check the site is published and loads for signed-out visitors, then scan again.",
            file: site.href,
          },
        ],
        checksRun: 0,
        pages,
        passed,
        ran: [],
      };
    }

    // Legal pages: visit privacy and terms to read them.
    const privacyHref = findLink(home, /privacy/i);
    const termsHref = findLink(home, /\bterms\b|conditions|\btos\b/i);
    if (privacyHref || termsHref) step("Reading your privacy policy and terms on the live site");
    const privacy = privacyHref ? await visitPage(context, privacyHref, { audit: false, collectBundles: false }) : undefined;
    const terms = termsHref && termsHref !== privacyHref ? await visitPage(context, termsHref, { audit: false, collectBundles: false }) : undefined;
    for (const p of [privacy, terms]) if (p?.ok) pages.push(p.url);
    // Other pages worth reading: pricing, sign-up, contact, cookies, accessibility, account deletion.
    const EXTRA: [string, RegExp, boolean][] = [
      ["pricing", /^(pricing|plans|upgrade|buy|subscribe)$|\/(pricing|plans)\b/i, true],
      ["signup", /^(sign ?up|register|get started|create (an )?account|join( now)?|start free|try (it )?free)$|\/(signup|sign-up|register|join)\b/i, true],
      ["contact", /^(contact( us)?|support|help)$|\/(contact|support)\b/i, false],
      ["cookies", /cookie (policy|notice)|\/cookies?\b/i, false],
      ["accessibility", /accessibility/i, false],
      ["deletion", /delete (your )?account|account deletion|data deletion|delete my data/i, false],
    ];
    const extra: Record<string, Visit> = {};
    const seenHref = new Set([site.href, privacy?.url, terms?.url].filter(Boolean) as string[]);
    for (const [name, re, audit] of EXTRA) {
      const href = findLink(home, re) ?? findLink(privacy ?? home, re);
      if (!href || seenHref.has(href) || new URL(href).origin !== site.origin) continue;
      seenHref.add(href);
      step(`Visiting ${new URL(href).pathname}`);
      const v = await visitPage(context, href, { audit, collectBundles: false });
      if (v.ok) {
        extra[name] = v;
        pages.push(v.url);
      }
    }
    const legalText = [privacy?.text ?? "", terms?.text ?? ""].join("\n");
    const allText = [home.text, legalText, ...Object.values(extra).map((v) => v.text)].join("\n");
    const allLinks = [...home.links, ...(privacy?.links ?? []), ...(terms?.links ?? []), ...Object.values(extra).flatMap((v) => v.links)];

    // --- Cookies and tracking (before any consent click) ---
    const trackers = vendorsIn(home.requests, ["analytics", "advertising", "session-replay"]);
    const replay = trackers.filter((v) => v.kind === "session-replay");
    const trackingCookies = home.cookies.filter((c) => TRACKING_COOKIES.test(c.name));
    const banner = home.consent.accept || home.consent.reject || home.consent.settings;

    if (trackers.length > 0) {
      findings.push({
        checkId: "CKS-01",
        severity: "high",
        title: "Trackers load before visitors consent",
        detail: `When someone first opens your site, before they click anything, it contacts ${trackers.map((v) => v.name).join(", ")}${
          trackingCookies.length ? ` and sets ${trackingCookies.slice(0, 5).map((c) => c.name).join(", ")}` : ""
        }. In the UK and EU these need consent first.`,
        fix: "Only load these tools after the visitor clicks Accept. Most consent tools can block scripts until then, and Google Consent Mode can hold Google tags back.",
        file: site.href,
      });
    } else passed.push("CKS-01");

    if (trackers.length > 0 && !banner) {
      findings.push({
        checkId: "CKS-02",
        severity: "high",
        title: "No cookie banner on your live site",
        detail: `Your site runs ${trackers.map((v) => v.name).join(", ")} but shows no consent banner.`,
        fix: "Add a consent banner with equally clear Accept and Reject buttons, and block tracking until the visitor accepts.",
        file: site.href,
      });
    }
    if (home.consent.accept && !home.consent.reject) {
      findings.push({
        checkId: "CKS-03",
        severity: "high",
        title: "Cookie banner has no Reject button",
        detail:
          "Your banner offers Accept on the first screen but no equally easy way to refuse. UK and EU regulators treat this as invalid consent and have fined sites for it.",
        fix: 'Put a "Reject all" button next to "Accept all", with the same size and prominence.',
        file: site.href,
      });
    }
    if (home.consent.continueWording) {
      findings.push({
        checkId: "CKS-04",
        severity: "high",
        title: '"By continuing to browse you agree" wording',
        detail: "Carrying on using a site isn't consent. Consent needs a clear action, like clicking Accept.",
        fix: "Replace the wording with a banner that has Accept and Reject buttons, and don't set non-essential cookies until Accept is clicked.",
        file: site.href,
      });
    }
    if (home.consent.reject) {
      step("Clicking Reject on your cookie banner and watching what still loads");
      const after = await visitAfterReject(await newSafeContext(browser, opts.allowPrivate), site.href);
      const still = after ? vendorsIn(after, ["analytics", "advertising", "session-replay"]) : [];
      if (still.length > 0) {
        findings.push({
          checkId: "CKS-06",
          severity: "high",
          title: "Trackers still run after visitors click Reject",
          detail: `After clicking your banner's reject button and reloading, the site still contacted ${still.map((v) => v.name).join(", ")}.`,
          fix: "Check your consent tool's settings so these tools are blocked when consent is refused, and test it with your browser's network tab.",
          file: site.href,
        });
      } else if (after) passed.push("CKS-06");
    }
    if (trackers.length > 0 && banner && !findLink(home, /cookie (settings|preferences)|manage (cookies|consent|preferences)|privacy choices|cookie choices/i) && !home.consent.settings) {
      findings.push({
        checkId: "CKS-09",
        severity: "med",
        title: "No way to change cookie choices later",
        detail: "Once the banner is closed, there's no link to change or withdraw consent. Withdrawing must be as easy as giving consent.",
        fix: 'Add a "Cookie settings" link to the footer that reopens the consent banner.',
        file: site.href,
      });
    }
    if (trackers.length > 0 && !findLink(home, /cookie/i) && !/cookie/i.test(privacy?.text ?? "")) {
      findings.push({
        checkId: "CKS-10",
        severity: "med",
        title: "No cookie list",
        detail: "Your site sets tracking cookies, but we found no cookie policy explaining what each one does, who sets it and how long it lasts.",
        fix: "Add a cookie policy page (many consent tools generate one) listing each cookie's name, purpose, lifetime and provider.",
        file: site.href,
      });
    }
    if (replay.length > 0) {
      findings.push({
        checkId: "CKS-15",
        severity: "high",
        title: `${replay.map((v) => v.name).join(", ")} records visitors before consent`,
        detail: "Session recording starts as soon as the page opens. Recording what people do and type needs consent first.",
        fix: "Only start session recording after consent, and mask all form fields in the tool's settings.",
        file: site.href,
      });
    }
    const embeds = vendorsIn(home.requests, ["embed", "fonts", "chat"]);
    if (embeds.length > 0) {
      findings.push({
        checkId: "CKS-20",
        severity: "med",
        title: "Third-party content loads before consent",
        detail: `Your homepage contacts ${embeds.map((v) => v.name).join(", ")} as soon as it opens, sending each visitor's IP address to them.`,
        fix: "Self-host fonts, use click-to-load placeholders for videos and maps, and only load chat widgets after consent or a click.",
        file: site.href,
      });
    }

    // --- Privacy ---
    if (!privacyHref) {
      findings.push({
        checkId: "PRV-01",
        severity: "high",
        title: "No privacy policy link on your homepage",
        detail: "We couldn't find a link to a privacy policy on your live homepage. It must be easy to find from every page.",
        fix: "Add a Privacy link to your site's footer.",
        file: site.href,
      });
    } else passed.push("PRV-01");
    if (privacy?.ok) {
      const lower = privacy.text.toLowerCase();
      const observed = vendorsIn(home.requests, ["analytics", "advertising", "session-replay", "chat"]);
      const unnamed = observed.filter((v) => !v.policyNames.some((n) => lower.includes(n)));
      if (unnamed.length > 0) {
        findings.push({
          checkId: "PRV-03",
          severity: "high",
          title: "Privacy policy doesn't name tools your site uses",
          detail: `Your live site uses ${unnamed.map((v) => v.name).join(", ")}, but your privacy policy doesn't mention them.`,
          fix: "List each tool in your privacy policy: what it collects, why, and the company behind it.",
          file: privacy.url,
        });
      }
      if (!/(last (updated|modified|revised)|effective (date|from|as of)|updated on|version date)/i.test(privacy.text)) {
        findings.push({
          checkId: "PRV-33",
          severity: "low",
          title: "Privacy policy has no date",
          detail: "Your privacy policy doesn't say when it was last updated, so people can't tell if it has changed.",
          fix: 'Add "Last updated: [date]" at the top and change it whenever you edit the policy.',
          file: privacy.url,
        });
      }
    }
    const ads = vendorsIn(home.requests, ["advertising"]);
    if (ads.length > 0 && !allLinks.some((l) => /do not sell|don'?t sell|your privacy choices|opt.out of (sale|sharing|targeted)/i.test(l.text))) {
      findings.push({
        checkId: "PRV-29",
        severity: "med",
        title: 'No "Do Not Sell or Share" link',
        detail: `Your site shares data with ${ads.map((v) => v.name).join(", ")} for advertising. Visitors from California and many other US states must be offered an opt-out link.`,
        fix: 'If you have US visitors, add a "Your Privacy Choices" or "Do Not Sell or Share My Personal Information" link to the footer that turns off ad tracking. If you don\'t, you can ignore this.',
        file: site.href,
      });
    }

    // --- Legal pages and business identity ---
    if (!termsHref) {
      findings.push({
        checkId: "LGL-06",
        severity: "med",
        title: "No terms link on your homepage",
        detail: "We couldn't find a link to terms of service on your live homepage.",
        fix: "Add a Terms link to the footer and at sign-up or checkout.",
        file: site.href,
      });
    } else passed.push("LGL-06");
    const hasEmail = EMAIL.test(allText) || allLinks.some((l) => l.href.startsWith("mailto:"));
    const hasAddress = POSTAL.test(allText);
    if (!hasEmail || !hasAddress) {
      findings.push({
        checkId: "LGL-01",
        severity: "high",
        title: "Business details not shown",
        detail: `Your homepage and legal pages don't show ${[!hasEmail && "an email address", !hasAddress && "a postal address"].filter(Boolean).join(" or ")}. UK and EU law require online businesses to show their name, a geographic address and an email address.`,
        fix: "Add your business name, address and email to the footer or an About/Contact page linked from every page. A registered office or mail-forwarding address is fine.",
        file: site.href,
      });
    }
    if (!hasEmail && !findLink(home, /contact|support|help/i)) {
      findings.push({
        checkId: "LGL-12",
        severity: "med",
        title: "No way to contact you",
        detail: "We found no email address and no contact or support link on your site.",
        fix: "Add a contact email (or a Contact page that shows one) linked from every page.",
        file: site.href,
      });
    }
    const sells = /(\/month|per month|\/mo\b|\/year|per year|subscribe|pricing|buy now|checkout|£\s?\d|\$\s?\d|€\s?\d)/i.test(home.text) || Boolean(findLink(home, /pricing|plans/i));
    if (sells && !/refund|cancel/i.test(allText) && !findLink(home, /refund|cancel/i)) {
      findings.push({
        checkId: "LGL-10",
        severity: "med",
        title: "No refund or cancellation policy",
        detail: "Your site takes payments, but we found no refund or cancellation information. Stripe and other payment providers require it, and so does consumer law.",
        fix: "Add a refund and cancellation section to your terms (or its own page), linked from pricing and checkout. Include the 14-day cancellation right for UK and EU consumers.",
        file: site.href,
      });
    }
    if (allLinks.some((l) => /ec\.europa\.eu\/consumers\/odr/i.test(l.href))) {
      findings.push({
        checkId: "LGL-17",
        severity: "low",
        title: "Link to the closed EU dispute platform",
        detail: "The EU online dispute resolution platform closed in July 2025, but your site still links to it.",
        fix: "Remove the link and the paragraph about it from your terms or footer.",
        file: site.href,
      });
    }
    const placeholder = PLACEHOLDER.exec(legalText);
    if (placeholder) {
      findings.push({
        checkId: "LGL-18",
        severity: "med",
        title: "Legal pages contain template placeholder text",
        detail: `Your legal pages still include "${placeholder[0]}". Template text suggests the policies weren't written for your app and may not match what it does.`,
        fix: "Replace every placeholder with your real details and read each section against what your app actually does.",
        file: privacy?.url ?? terms?.url,
        evidence: placeholder[0],
      });
    }
    const claim = COMPLIANCE_CLAIM.exec(allText);
    if (claim) {
      findings.push({
        checkId: "LGL-14",
        severity: "med",
        title: `Claim to check: "${claim[0]}"`,
        detail: "Your site claims a certification or compliance status. If it isn't strictly true and current, it's a misleading claim. There's no such thing as official GDPR certification for most apps.",
        fix: "Remove the claim, or link to evidence such as the audit report or certificate.",
        file: site.href,
        evidence: claim[0],
      });
    }
    const secClaim = SECURITY_CLAIM.exec(allText);
    if (secClaim) {
      findings.push({
        checkId: "SEC-32",
        severity: "med",
        title: `Security claim to check: "${secClaim[0]}"`,
        detail: "Vague security claims can count as misleading if your setup doesn't back them up.",
        fix: "Describe what you actually do instead, for example \"data encrypted in transit and at rest\".",
        file: site.href,
        evidence: secClaim[0],
      });
    }

    // --- Payments ---
    const urgency = URGENCY_TEXT.exec(home.text);
    if (urgency) {
      findings.push({
        checkId: "PAY-14",
        severity: "high",
        title: `Urgency message on your live site: "${urgency[0]}"`,
        detail: "If this isn't strictly true, it's a banned practice in the UK and EU.",
        fix: "Only show real stock, viewer or deadline information, read from live data.",
        file: site.href,
        evidence: urgency[0],
      });
    }
    const noRefunds = NO_REFUNDS.exec(legalText);
    if (noRefunds) {
      findings.push({
        checkId: "PAY-18",
        severity: "med",
        title: `"${noRefunds[0]}" in your terms`,
        detail: "UK and EU consumers have legal rights to refunds for faulty services and to cancel within 14 days. A blanket \"no refunds\" statement misleads them about those rights and can't be enforced.",
        fix: "Replace it with your actual policy, and say it doesn't affect statutory rights.",
        file: terms?.url ?? privacy?.url,
        evidence: noRefunds[0],
      });
    }

    // --- Security in shipped code ---
    const bundleCtx = {
      files: home.bundles.map((content, i) => ({ path: `live-bundle-${i}.js`, content })),
      allPaths: [],
      lockPackages: [],
      options: {},
    } as RepoContext;
    const leaked = (await secretsCheck.run(bundleCtx)).filter((f) => !/public variable/i.test(f.title));
    for (const f of leaked) {
      findings.push({
        ...f,
        checkId: "KEY-03",
        title: `${f.title.replace(" in the code", "")} in your live site's JavaScript`,
        detail: "This key is in the JavaScript your site sends to every visitor. Anyone can open developer tools and copy it.",
        file: site.href,
      });
    }
    const supa = await supabaseProbe(home.bundles, opts);
    findings.push(...supa.findings);
    if (supa.ran && supa.findings.length === 0) passed.push("SEC-01");
    findings.push(...(await sourceMapProbe(home.scripts.filter((s) => s.sameOrigin).map((s) => s.url), opts)));
    const cdnNoSri = home.scripts.filter((s) => !s.sameOrigin && !s.integrity && STATIC_CDN.test(hostOf(s.url)));
    if (cdnNoSri.length > 0) {
      findings.push({
        checkId: "SEC-17",
        severity: "med",
        title: "Scripts from public CDNs load without integrity checks",
        detail: `${cdnNoSri.slice(0, 3).map((s) => s.url).join(", ")} ${cdnNoSri.length === 1 ? "is" : "are"} loaded with no integrity hash. If the CDN were compromised, the changed script would run on your site.`,
        fix: "Add integrity and crossorigin attributes to these script tags, or bundle the libraries with your app.",
        file: site.href,
      });
    }
    findings.push(...(await headerAndFileProbes(site, opts)));

    // --- Accessibility ---
    const byCheck = new Map<string, Finding>();
    for (const v of home.axe) {
      const map = AXE_MAP[v.id];
      if (!map || byCheck.has(map.id)) continue;
      byCheck.set(map.id, {
        checkId: map.id,
        severity: map.id === "ACC-11" || map.id === "ACC-15" || map.id === "ACC-10" ? "med" : "high",
        title: map.title(v.nodes),
        detail: `An automated accessibility audit of your homepage found: ${v.help}. First example: ${v.target}.`,
        fix: map.fix,
        file: site.href,
        evidence: v.target,
      });
    }
    findings.push(...byCheck.values());
    const overlay = home.requests.find((u) => OVERLAY_HOSTS.test(hostOf(u)));
    if (overlay) {
      findings.push({
        checkId: "ACC-21",
        severity: "med",
        title: "Accessibility overlay widget in use",
        detail: "Overlay widgets don't fix the underlying code, disabled users' groups advise against them, and sites using them are still sued.",
        fix: "Fix the issues in your code instead (this report lists the main ones) and remove the overlay.",
        file: site.href,
      });
    }
    if (!findLink(home, /accessibility/i)) {
      findings.push({
        checkId: "ACC-20",
        severity: "low",
        title: "No accessibility statement",
        detail: "There's no accessibility statement explaining how your site meets accessibility standards and how to report problems. The European Accessibility Act requires one for many consumer services.",
        fix: "Add an Accessibility page saying which standard you aim for (WCAG 2.2 AA), known issues, and an email for reporting problems. Link it from the footer.",
        file: site.href,
      });
    }

    // --- Keyboard, focus, media and flows ---
    const ran = new Set<string>([...LIVE_CHECK_IDS, "KEY-03", "ABU-08"]);
    step("Using your site with only a keyboard");
    const keys = await probeInteractions(context, site.href);
    if (keys) {
      if (banner) {
        if (!keys.bannerReachable) {
          findings.push({
            checkId: "CKS-25",
            severity: "med",
            title: "Cookie banner can't be reached with the keyboard",
            detail: "We pressed Tab through your homepage and never reached the banner's buttons. Keyboard and screen reader users can't make a choice.",
            fix: "Put the banner early in the page's focus order (or move focus to it when it opens), and use real <button> elements with clear names.",
            file: site.href,
          });
        } else passed.push("CKS-25");
      }
      if (keys.focused >= 3 && keys.withIndicator / keys.focused < 0.5) {
        findings.push({
          checkId: "ACC-05",
          severity: "high",
          title: "No visible focus on most links and buttons",
          detail: `We tabbed through ${keys.focused} elements on your homepage and only ${keys.withIndicator} showed a visible focus style. Keyboard users can't see where they are.`,
          fix: "Add a clear focus style, for example :focus-visible { outline: 2px solid; outline-offset: 2px; }, and don't remove outlines without a replacement.",
          file: site.href,
        });
      }
      if (keys.pointerOnly.count > 0) {
        findings.push({
          checkId: "ACC-04",
          severity: "high",
          title: `${keys.pointerOnly.count} clickable element${keys.pointerOnly.count === 1 ? "" : "s"} keyboards can't reach`,
          detail: `These look clickable (pointer cursor) but aren't links or buttons and can't be reached with Tab. First example: ${keys.pointerOnly.sample}.`,
          fix: "Use <button> or <a> for anything clickable, or add role, tabindex=\"0\" and keyboard handlers.",
          file: site.href,
          evidence: keys.pointerOnly.sample,
        });
      }
      const noCaptions = keys.videos.find((v) => !v.track && !v.muted);
      if (noCaptions) {
        findings.push({ checkId: "ACC-09", severity: "high", title: "Video on your live site has no captions", detail: "A video with sound has no captions track.", fix: "Add captions (a <track kind=\"captions\"> file) or burn them into the video.", file: site.href, evidence: noCaptions.src });
      }
      const auto = keys.videos.find((v) => v.autoplay && !v.controls);
      if (auto) {
        findings.push({ checkId: "ACC-13", severity: "med", title: "Video plays by itself with no controls", detail: "Moving content that starts automatically must be easy to pause or stop.", fix: "Add controls, or a pause button, and don't autoplay with sound.", file: site.href, evidence: auto.src });
      }
      for (const id of ["ACC-04", "ACC-05", "ACC-09", "ACC-13", "CKS-25"]) ran.add(id);
    }
    const flows = [extra.signup, extra.pricing].filter(Boolean) as Visit[];
    if (flows.length) {
      ran.add("ACC-17");
      const blocking = flows.flatMap((v) => v.axe.filter((a) => ["label", "button-name", "select-name", "aria-required-attr", "aria-input-field-name", "link-name"].includes(a.id)).map((a) => ({ v, a })));
      if (blocking.length) {
        const { v, a } = blocking[0];
        findings.push({
          checkId: "ACC-17",
          severity: "high",
          title: "Sign-up or checkout can't be completed with a screen reader",
          detail: `On ${new URL(v.url).pathname}, an accessibility audit found: ${a.help}. Screen reader users can't tell what to enter or press.`,
          fix: "Give every field a label and every button a name on your sign-up, pricing and checkout pages.",
          file: v.url,
          evidence: a.target,
        });
      }
    }
    if (sells) {
      ran.add("PAY-06").add("PAY-30");
      const recurring = /(\/month|per month|\/mo\b|\/year|per year|monthly|annually|subscription)/i.test(allText);
      if (recurring && !allLinks.some((l) => /withdraw|cancel (your )?(contract|subscription|plan) here|cancel subscription/i.test(l.text)) && !/withdraw from (the|this|your) contract|withdrawal (button|function)/i.test(allText)) {
        findings.push({
          checkId: "PAY-06",
          severity: "med",
          title: "No withdrawal button for EU customers",
          detail: "From 19 June 2026, EU consumers who sign up online must be able to withdraw using a clearly labelled button, available for the whole 14-day period, with a two-step confirmation.",
          fix: "Add a \"Withdraw from contract\" (or \"Cancel contract here\") button in account settings or the footer, with a confirmation step and an email receipt.",
          file: site.href,
        });
      }
      const missing = [!/refund/i.test(allText) && "a refund policy", !termsHref && "terms", !(hasEmail || findLink(home, /contact|support/i)) && "contact details"].filter(Boolean) as string[];
      if (missing.length) {
        findings.push({
          checkId: "PAY-30",
          severity: "high",
          title: "Site doesn't meet payment provider rules",
          detail: `Stripe, PayPal and card networks require sites that take payments to show ${missing.join(", ")}. Missing these can get your account paused.`,
          fix: "Add a refund policy, terms and a contact email, all linked from your footer and checkout.",
          file: site.href,
        });
      }
    }
    if (privacy?.ok) {
      ran.add("PRV-31");
      const hurdle = /(must|need to|have to) (log ?in|sign ?in|have an account|create an account)[^.]{0,80}(request|exercise|opt.?out)|(copy|scan|photo) of (your )?(passport|id card|driving licen[cs]e|government id)|notari[sz]ed/i.exec(privacy.text);
      if (hurdle) {
        findings.push({
          checkId: "PRV-31",
          severity: "med",
          title: "Privacy requests need an account or ID",
          detail: `Your policy says: "${hurdle[0].slice(0, 100)}". US state laws don't let you require an account to opt out, and asking for ID by default is excessive.`,
          fix: "Accept opt-outs and requests by email or a simple form, and only ask for extra details when you genuinely can't confirm who someone is.",
          file: privacy.url,
          evidence: hurdle[0].slice(0, 100),
        });
      }
    }

    // --- Text checks on the live pages (for policies and pricing hosted outside the code) ---
    const pageFiles = [
      { name: "home", v: home },
      { name: "privacy", v: privacy },
      { name: "terms", v: terms },
      ...Object.entries(extra).map(([name, v]) => ({ name, v })),
    ].filter((p) => p.v?.ok && p.v.html);
    const liveCtx = {
      files: pageFiles.map((p) => ({ path: `live/${p.name}.html`, content: p.v!.html })),
      allPaths: pageFiles.map((p) => `live/${p.name}.html`),
      lockPackages: [],
      options: {},
    } as RepoContext;
    const urlFor = new Map(pageFiles.map((p) => [`live/${p.name}.html`, p.v!.url]));
    const profile = detectProfile(liveCtx);
    for (const check of [legalTextCheck, billingFlowsCheck]) {
      try {
        const covered = new Set((check.coverage ? check.coverage(liveCtx) : check.ids).filter((id) => LIVE_TEXT_IDS.includes(id)));
        if (check === billingFlowsCheck && !profile.payments) continue;
        for (const id of covered) ran.add(id);
        for (const f of await check.run(liveCtx)) {
          if (!covered.has(f.checkId)) continue;
          findings.push({ ...f, file: urlFor.get(f.file ?? "") ?? site.href, line: undefined, fromLiveText: true });
        }
      } catch {
        // a text check failing must not sink the live check
      }
    }

    // --- Email domain ---
    const dns = await emailDnsProbe(site);
    findings.push(...dns.findings);

    return { findings: toCatalogFindings(findings), checksRun: ran.size, pages, passed: toCatalogIds(passed), ran: toCatalogIds(ran), profile, text: allText.slice(0, 200_000) };
  } finally {
    await browser.close();
  }
}

export { HOST_VENDORS };
