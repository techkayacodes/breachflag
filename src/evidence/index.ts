import { CATALOG } from "@/lib/catalog";
import type { AppProfile } from "@/coverage/profile";
import { notApplicableReason } from "@/coverage/applies";
import type { Finding, RepoContext } from "@/scanner/types";
import { code } from "@/scanner/checks/helpers";
import { legalText, plainText, siteText } from "@/scanner/checks/kit";

// Evidence checks: the last step of every scan. Some checks are about how the
// business runs (supplier agreements, breach plans, backups, risk
// assessments), which no scanner can see. For each check still open, we look
// for evidence in the repository's docs, the policies, the live site and the
// code. If we find none, the result is "No evidence found", never a guess.
// Owners can record how they handle anything in docs/compliance.md (citing
// the check ID or describing it), and the next scan reads it.

export type EvidenceCorpus = {
  /** Docs and notes in the repository (compliance.md, SECURITY.md, docs/...). */
  docs: string;
  /** Privacy policy, terms and page copy from the code. */
  site: string;
  /** Code, comments stripped. */
  code: string;
  paths: string[];
};

const DOC_PATH =
  /(^|\/)(docs?|compliance|policies|policy|legal|security|handbook|\.github)\/.*\.(md|mdx|txt)$|(^|\/)(SECURITY|COMPLIANCE|PRIVACY|INCIDENT[S]?|BREACH|DPIA|ROPA|RISK|SAFETY|TRUST|CONTRIBUTING|README)[^/]*\.(md|mdx|txt)$/i;

export function buildCorpus(ctx: RepoContext): EvidenceCorpus {
  const docs = ctx.files.filter((f) => DOC_PATH.test(f.path)).map((f) => `${f.path}\n${f.content}`).join("\n").slice(0, 400_000);
  const site = [legalText(ctx, "privacy"), legalText(ctx, "terms"), siteText(ctx)].join(" ").slice(0, 400_000);
  const source = code(ctx).map((f) => f.content).join("\n").slice(0, 2_000_000);
  return { docs, site, code: source, paths: ctx.allPaths.slice(0, 20_000) };
}

type Rule = {
  /** Evidence in docs, policies, the site or live pages. */
  text?: RegExp;
  /** Evidence in code. */
  code?: RegExp;
  /** Evidence in file names. */
  path?: RegExp;
  title: string;
  detail: string;
  fix: string;
};

const R: Record<string, Rule> = {
  "PRV-13": { text: /data processing (agreement|addendum|terms)|\bdpas?\b|sub-?processor (list|agreement)/i, title: "No evidence of data processing agreements with your suppliers", detail: "Every service that handles users' data for you (hosting, database, email, analytics, AI, payments) needs a data processing agreement. Many include one in their terms, but some need accepting in settings.", fix: "Check each supplier's DPA (Supabase, Vercel, Stripe and most AI APIs include one in their terms; some need accepting in settings), keep a list in docs/compliance.md, and say so in your privacy policy." },
  "PRV-16": { text: /record of processing|records of processing|\bropa\b|data (map|inventory|register)|processing activities/i, path: /ropa|data-?map|processing-?record/i, title: "No evidence of a record of the personal data you hold", detail: "UK and EU law expect a simple record of what personal data you process, why, the lawful basis, who receives it and how long you keep it.", fix: "Make a table in docs/compliance.md (the ICO has a free template): each type of data, purpose, lawful basis, recipients and retention." },
  "PRV-17": { text: /\bdpia\b|data protection impact assessment|privacy impact assessment/i, path: /dpia/i, title: "No evidence of a data protection impact assessment", detail: "High-risk processing, such as sensitive data at scale, profiling, children's data or new AI uses, needs an impact assessment before you start.", fix: "Use the ICO's DPIA template to assess the risks and how you reduce them, and keep it in docs/." },
  "PRV-21": { text: /breach (plan|response|procedure|notification)|incident (response|plan|management|log)|72 hours|notify the ico/i, path: /incident|breach/i, title: "No evidence of a data breach plan", detail: "If personal data leaks, you have 72 hours to tell the regulator, and must tell affected users when they're at high risk. Without a plan, that's hard to do in time.", fix: "Write a one-page plan in docs/: how you'd notice, who decides, how to report to the ICO, how you'd email users, and an incident log." },
  "PRV-18": { text: /ico (registration|reference|registration number)|registered with the (ico|information commissioner)|data protection (fee|registration)|\bZ[A-Z]\d{6}\b|\bZ\d{7}\b/i, title: "No ICO registration shown", detail: "UK businesses that handle personal data must pay the ICO data protection fee each year (most pay £52). Showing your registration number lets customers and BreachFlag check it.", fix: "Pay or renew at ico.org.uk/fee, then add \"ICO registration number: Z1234567\" to your privacy policy." },
  "PRV-34": { text: /45 days|forty-five days|appeal (the |our )?(decision|outcome)|right to appeal/i, title: "No evidence of US response times or an appeal route", detail: "US state privacy laws require replies to rights requests within 45 days and a way to appeal a refusal.", fix: "Add to your privacy policy that US requests are answered within 45 days and how to appeal." },
  "LGL-15": { text: /company number|registered (office|in england)|vat (number|no)/i, code: /invoice_creation\s*:\s*\{[^}]*(custom_fields|footer)|invoice_settings|account_tax_ids/i, title: "No evidence your invoices show your business details", detail: "Business emails, invoices and order forms must show your business name and, for companies, the company number and registered office.", fix: "Add your business details to Stripe's invoice and receipt settings (Settings, then Business), and to your email footers." },
  "PAY-12": { text: /(notice|notify|tell|email)[^.]{0,80}price (change|increase|rise)|price (change|increase|rise)s?[^.]{0,100}(notice|notify|email|days)/i, title: "No evidence you warn customers before price rises", detail: "Raising prices for existing subscribers without clear notice and a chance to cancel can break consumer law.", fix: "Add to your terms that you'll give at least 30 days' notice of price rises by email, with the option to cancel." },
  "PAY-19": { text: /refund[^.]{0,100}(14|fourteen) days|within (14|fourteen) days[^.]{0,80}refund/i, code: /refunds\.create\(/, title: "No evidence of refunds within 14 days", detail: "When a UK or EU consumer cancels in the 14-day period, you must refund them within 14 days.", fix: "Say in your terms that refunds are made within 14 days, and refund through Stripe as soon as a cancellation comes in." },
  "MKT-01": { code: /marketing_?(consent|opt_?in)|newsletter_?(consent|opt_?in)|accepts_?marketing|email_?opt_?in/i, text: /double opt-?in|confirm your subscription/i, title: "No evidence your marketing list is opt-in", detail: "Marketing emails can only go to people who opted in, or to existing customers with an opt-out each time. We found no record of opt-in consent.", fix: "Store marketing consent (and when it was given) separately from accounts, and only email people who have it." },
  "MKT-05": { code: /unsubscribe|list-unsubscribe|suppress(ion)?|email_?opt_?out/i, title: "No evidence unsubscribes are handled", detail: "Gmail and Yahoo expect unsubscribes processed within 2 days, and US law within 10 business days.", fix: "Use your email provider's unsubscribe handling with the List-Unsubscribe header, and keep a suppression list." },
  "MKT-09": { text: /double opt-?in|only (email|contact) people who (signed up|opted in)|we (never|don't) (buy|rent|scrape) (email|contact) lists/i, title: "No record of where your contacts came from", detail: "Bought, scraped or guessed email lists are the most common cause of marketing fines.", fix: "Only email people who signed up themselves, keep a record of where each contact came from, and note that in docs/compliance.md." },
  "MKT-10": { text: /sole traders?[^.]{0,80}(consent|opt)|b2b (email|marketing)[^.]{0,80}(consent|individual)/i, title: "No evidence cold business emails follow the rules", detail: "In UK law, sole traders and partnerships count as individuals, so cold marketing emails to them need consent.", fix: "Only send cold emails to limited companies' generic or role addresses, or get consent first. Record your approach in docs/compliance.md." },
  "MKT-12": { code: /sms_?(consent|opt_?in)|whatsapp_?(consent|opt_?in)|text_?message_?consent/i, title: "No evidence of consent for marketing texts", detail: "Marketing texts and WhatsApp messages need prior consent, and in the US prior written consent.", fix: "Collect a separate, unticked opt-in for texts, store when it was given, and include STOP in every message." },
  "MKT-16": { text: /complaint rate|spam rate|postmaster tools/i, title: "No evidence you watch your spam complaint rate", detail: "Gmail and Yahoo block senders whose spam complaint rate reaches 0.3%.", fix: "Set up Google Postmaster Tools for your sending domain and check your email provider's complaint rate monthly." },
  "MKT-22": { text: /telephone preference service|\btps\b|do not call (registry|register)/i, title: "No evidence calls are screened against the TPS", detail: "Marketing calls must be screened against the UK Telephone Preference Service and the US Do Not Call registry.", fix: "Screen numbers against TPS and the DNC registry before calling, and keep your own do-not-call list." },
  "MON-01": { text: /backups?|point[- ]in[- ]time recovery|\bpitr\b|restore (test|drill)/i, code: /pg_dump|supabase db dump|backup/i, path: /backup/i, title: "No evidence of tested backups", detail: "Without working backups, one bad migration or deleted table loses users' data for good, and losing it counts as a breach.", fix: "Turn on daily backups (Supabase Pro includes them, point-in-time recovery is an add-on), try a restore, and note it in docs/compliance.md." },
  "MON-03": { text: /(two-factor|2fa|mfa)[^.]{0,80}(github|admin|hosting|accounts)|access review|offboarding|least privilege/i, path: /CODEOWNERS$/, title: "No evidence admin access is controlled", detail: "Shared admin logins, or old contractors who still have access, are a common way in for attackers.", fix: "Give everyone their own login with two-factor sign-in on GitHub, hosting, database and Stripe, remove anyone who's left, and note when you last checked." },
  "SEC-29": { text: /vulnerability (disclosure|report)|report (a )?security (issue|vulnerability)|security\.txt|bug bounty/i, path: /SECURITY\.md$|security\.txt$/i, title: "No evidence of a way to report security problems", detail: "Software sold in the EU will need a process to report actively exploited vulnerabilities within 24 hours (Cyber Resilience Act), and anyone should be able to report a problem to you.", fix: "Add SECURITY.md and /.well-known/security.txt with a contact email, and write down how you'd handle a report." },
  "SEC-33": { text: /default password|security update period|support period/i, title: "No evidence of device security commitments", detail: "UK law bans default passwords on connected devices and requires a stated security update period.", fix: "Use unique passwords per device, publish how long you'll provide security updates, and give a way to report vulnerabilities." },
  "CST-16": { text: /spend(ing)? (cap|limit)|budget (alert|cap|limit)|usage limit|hard limit|spend management/i, title: "No evidence of spending caps with your providers", detail: "If someone abuses your app, a spending cap is what stops a bad day becoming a five-figure bill. OpenAI, Anthropic, Vercel, Supabase and Twilio all let you set one.", fix: "Set a monthly budget and alerts with each paid provider (OpenAI usage limits, Vercel Spend Management, Supabase spend cap), then note them in docs/compliance.md." },
  "CST-17": { code: /botid|@vercel\/firewall|attack ?challenge|cloudflare|arcjet|turnstile/i, text: /firewall|bot protection|attack challenge|cloudflare|waf\b/i, title: "No evidence of bot or firewall protection", detail: "Pages and APIs that cost money to serve can be hammered by bots. Hosting firewalls and bot checks block most of it before it reaches your bill.", fix: "Turn on your host's firewall and bot protection (Vercel Firewall and BotID, or Cloudflare in front), and add a rate limit rule on API routes." },
  "HST-10": { text: /network restrictions?|ip allow ?list|allowed ips|ssl enforcement|database (is )?not (publicly )?reachable/i, title: "No evidence your database is network-restricted", detail: "If the database accepts connections from anywhere, a leaked password is all an attacker needs.", fix: "Turn on network restrictions and SSL enforcement in your database settings, and note it in docs/compliance.md." },
  "MON-07": { text: /rotate (all )?(keys|secrets)|revoke (all )?sessions|sign (everyone|all users) out|incident (runbook|playbook)|key rotation/i, title: "No evidence of a plan to rotate keys after a leak", detail: "When a key leaks, you need to replace every key and sign everyone out within minutes, not work it out under pressure.", fix: "Write a short runbook in docs/: where each key lives, how to rotate it, and how to sign all users out." },
  "MON-09": { text: /(two-factor|2fa|mfa)[^.]{0,80}(github|vercel|registrar|domain|hosting)|recovery codes|backup owner/i, title: "No evidence your key accounts are protected", detail: "GitHub, your host and your domain registrar control the whole app. If one is taken over, or you lose access, so is everything else.", fix: "Turn on two-factor sign-in for GitHub, your host, database and registrar, store recovery codes safely, and note it in docs/compliance.md." },
  "KEY-11": { code: /rk_live_|rk_test_|restricted key/i, text: /restricted key|least privilege|scoped (key|token)/i, title: "No evidence your keys are limited to what they need", detail: "A full-access key does the most damage if it leaks. Many providers let you make keys that can only do one job.", fix: "Use restricted keys where you can (Stripe restricted keys, scoped GitHub tokens, project-limited AI keys)." },
  "KEY-12": { text: /separate (test|staging|preview) keys|test keys in preview|live keys only in production/i, title: "No evidence test and live keys are kept apart", detail: "If preview and test sites use live keys, a leak from a test site hits real customers and real money.", fix: "Use test keys for preview and development environments, and live keys only in production settings." },
  "ABU-10": { code: /banned_until|ban_duration|is_?suspended|is_?banned|blocked_?users|suspend(User|ed)/i, title: "No way to suspend a user found", detail: "When someone abuses your app, you need to stop them straight away. We found no way to suspend or ban an account.", fix: "Add a suspended flag that your rules and API check (Supabase can also ban users with ban_duration)." },
  "ACC-23": { text: /(phone|email|text relay|relay uk|bsl|sign language)[^.]{0,80}(support|contact)|alternative (format|ways to contact)/i, title: "No evidence your support works for disabled customers", detail: "If support is only through one channel (for example a chat widget), some disabled customers can't use it.", fix: "Offer at least two ways to contact you, such as email and chat, and say so on your contact and accessibility pages." },
  "ACC-24": { text: /\bvpat\b|accessibility conformance report|\bacr\b|section 508/i, path: /vpat|acr/i, title: "No accessibility conformance report", detail: "US public bodies and schools ask for an accessibility conformance report (a VPAT) before buying.", fix: "Fill in the free VPAT template against WCAG 2.2 AA and publish it." },
  "KID-05": { text: /(children|child|minor)[^.]{0,120}(retention|security (program|programme)|information security)/i, title: "No evidence of written policies for children's data", detail: "US children's privacy rules (updated in 2025) require a written retention policy and a written security programme for children's data.", fix: "Write both (a page each is fine) and keep them in docs/." },
  "KID-11": { text: /\bdpia\b|impact assessment/i, title: "No evidence of an impact assessment for children's data", detail: "Processing children's data is high risk, so UK and EU law expect a data protection impact assessment.", fix: "Use the ICO's Children's Code self-assessment and DPIA template, and keep the result in docs/." },
  "KID-18": { text: /age rating/i, title: "No evidence your app store age rating has been reviewed", detail: "Age rating answers must match what's in the app, including user chat and AI features, and must be updated when features change.", fix: "Review the age rating questionnaire in App Store Connect and Play Console after each big feature, and note the date in docs/compliance.md." },
  "KID-19": { code: /DeclaredAgeRange|AgeRangeService|AgeSignals|age[_-]?signals?|requestAgeRange/i, title: "No handling of app store age signals", detail: "New US state laws (Texas, Utah, Louisiana, California) require apps to use the age signals the app stores provide.", fix: "Use Apple's Declared Age Range API and Google Play's Age Signals API, and apply age-appropriate settings." },
  "KID-20": { text: /\bferpa\b|student (data|privacy)|school (official|agreement)|data privacy agreement/i, title: "No student privacy terms", detail: "US schools need education products to sign student data privacy terms (FERPA and state laws).", fix: "Publish student data privacy terms, or sign the Student Data Privacy Consortium's standard agreement." },
  "UGC-01": { text: /illegal content risk assessment|online safety act|risk assessment[^.]{0,80}(illegal|harm|content)/i, path: /risk-?assessment/i, title: "No evidence of an illegal content risk assessment", detail: "UK services where users can share content must assess the risk of illegal content and keep the assessment up to date.", fix: "Use Ofcom's free risk assessment guidance, write it up and keep it in docs/." },
  "UGC-02": { text: /(review|reviewed|update)[^.]{0,60}risk assessment|risk assessment[^.]{0,60}(yearly|annually|every year|reviewed)/i, title: "No evidence the risk assessment is reviewed", detail: "Ofcom expects the risk assessment reviewed every year and before significant product changes.", fix: "Add a review date to your risk assessment and update it before big feature launches." },
  "UGC-06": { text: /(responsible|accountable) (for|person)[^.]{0,80}(online safety|content moderation)|online safety (lead|officer)/i, title: "No one named as responsible for online safety", detail: "Ofcom expects a named person accountable for online safety duties.", fix: "Name the person (for a solo founder, that's you) in your risk assessment and docs/compliance.md." },
  "UGC-09": { text: /(eu|legal) representative|article 13 (dsa|digital services act)|representative in the (eu|european union)/i, title: "No EU legal representative named", detail: "Services based outside the EU with users sharing content there need a legal representative in the EU under the Digital Services Act.", fix: "Appoint an EU representative (services exist for this) and name them in your terms." },
  "UGC-11": { text: /(report|notify|tell)[^.]{0,60}(police|law enforcement|authorities)|threat to (life|safety)/i, title: "No process to alert police to serious crimes", detail: "Under the EU Digital Services Act, you must tell the authorities if you become aware of content suggesting a threat to someone's life or safety.", fix: "Write a short process: who reviews reports, when to contact police, and how. Keep it in docs/." },
  "UGC-15": { text: /\bncmec\b|cybertipline|child sexual abuse material[^.]{0,80}report/i, title: "No process to report child sexual abuse material", detail: "US services must report child sexual abuse material to NCMEC, and UK services to the NCA.", fix: "Register with NCMEC's CyberTipline, write down how you'd report, and never delete reported material before preserving it as required." },
  "UGC-16": { text: /intimate image|take it down act|48 hours[^.]{0,80}(remove|removal)/i, title: "No process to remove intimate images within 48 hours", detail: "The US TAKE IT DOWN Act requires removing non-consensual intimate images within 48 hours of a valid request (from May 2026).", fix: "Add a reporting form or email for intimate images and a process to remove them within 48 hours." },
  "IPL-06": { text: /®|registered trade ?mark|trade ?mark (search|registration|application)|™/i, title: "No evidence of a trade mark check", detail: "If your product name, logo or domain clashes with a registered trade mark, you could be forced to rebrand.", fix: "Search the UK IPO, EUIPO and USPTO registers for your name in your class, and note the result in docs/compliance.md." },
  "IPL-12": { text: /(ip|intellectual property|copyright) assignment|assign(s|ed)? (all )?(rights|copyright)|contributor (licen[cs]e )?agreement|\bcla\b/i, title: "No evidence contributors signed their work over", detail: "Freelancers, agencies and co-founders own what they made unless they've assigned it. That can block a sale or investment.", fix: "Get a short IP assignment signed by everyone who contributed (or note in docs/compliance.md that you built it alone)." },
  "IPL-13": { text: /employer[^.]{0,80}(no claim|consent|permission|confirmed)|built (entirely )?(outside|in my own time)/i, title: "No evidence your employer has no claim", detail: "Employment contracts often give employers rights over things built at work or on work equipment.", fix: "Check your contract's IP clause and, if unclear, get written confirmation from your employer. Note it in docs/compliance.md." },
  "IPL-14": { text: /(human[- ]?(authored|created|made|edited)|designed by)[^.]{0,80}(logo|brand|assets?|code)|copyright registration/i, title: "No evidence key brand assets have human authorship", detail: "Assets made purely by AI may have no copyright protection, especially in the US, so others could copy them.", fix: "Have a person create or substantially edit your logo and key brand assets, and keep the working files." },
  "IPL-18": { text: /(nda|confidential|client (material|data))[^.]{0,80}(ai|llm|chatgpt|claude)/i, title: "No evidence of a rule on confidential material in AI tools", detail: "Pasting confidential or client material into AI tools can breach an NDA or client contract.", fix: "Write a short rule in docs/compliance.md on what can and can't go into AI tools, and use business plans that don't train on your data." },
  "APP-20": { text: /trader status|\bdsa\b[^.]{0,60}trader|trader (information|details)/i, title: "No evidence of EU trader status declared", detail: "Apple and Google require developers distributing in the EU to declare whether they're a trader and, if so, show verified contact details.", fix: "Declare trader status in App Store Connect and Play Console and complete the verification." },
};

export const EVIDENCE_IDS = Object.keys(R);

export type EvidenceResult = { findings: Finding[]; ran: string[] };

/**
 * Looks for evidence for each open check. Checks with no specific rule get a
 * generic search: the check ID or its subject named in docs/compliance.md.
 */
export function runEvidence(corpus: EvidenceCorpus, profile: AppProfile, openIds: string[], liveText = ""): EvidenceResult {
  const text = [corpus.docs, corpus.site, plainText(liveText)].join("\n");
  const findings: Finding[] = [];
  const ran: string[] = [];
  for (const id of openIds) {
    const item = CATALOG.find((b) => b.id === id);
    if (!item || notApplicableReason(id, profile)) continue;
    ran.push(id);
    // A note that names the check ID counts as evidence.
    if (new RegExp(`\\b${id}\\b`).test(corpus.docs)) continue;
    const rule = R[id];
    if (rule) {
      const found =
        (rule.text && rule.text.test(text)) ||
        (rule.code && rule.code.test(corpus.code)) ||
        (rule.path && corpus.paths.some((p) => rule.path!.test(p)));
      if (found) continue;
      findings.push({ checkId: id, severity: item.severity, title: rule.title, detail: rule.detail, fix: rule.fix, noEvidence: true });
    } else {
      findings.push({
        checkId: id,
        severity: item.severity,
        title: `Couldn't confirm: ${item.check.replace(/\.$/, "").slice(0, 110)}`,
        detail: `Our automated checks couldn't settle this either way, and we found no note in your repository or on your site that covers it. The rule: ${item.rule}.`,
        fix: `Check this yourself. When it's handled, add a line to docs/compliance.md starting "${id}:" saying how, and the next scan will read it.`,
        noEvidence: true,
      });
    }
  }
  return { findings, ran };
}
