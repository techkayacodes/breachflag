import type { Check, Finding } from "../types";
import { appKind, code, hasDep, HEALTH_SIGNALS } from "./helpers";
import { detectVendors } from "./detect";
import { first, issue, legalText, serverFiles, uiFiles } from "./kit";
import { detectProfile } from "@/coverage/profile";

// Consent, in code: how the banner is set up, what fires before it, server-side
// tracking, phone tracking, email tracking pixels and what forms collect.

const CATEGORY_CONFIG = /(analytics|statistics|marketing|advertising|ad_storage|analytics_storage|functional|preferences)\s*:\s*(\{|true|false|["'])/i;
const GTM_SNIPPET = /googletagmanager\.com\/gtm\.js|<GoogleTagManager\b|GTM-[A-Z0-9]{5,}/;
const CONSENT_DEFAULT = /gtag\(\s*["']consent["']\s*,\s*["']default["']/;
const SERVER_TRACKING = /graph\.facebook\.com\/v\d+\.\d+\/\d+\/events|google-analytics\.com\/mp\/collect|business-api\.tiktok\.com\/open_api\/v\d\.\d\/event\/track|api\.segment\.io|api2\.amplitude\.com|api\.mixpanel\.com\/track|conversions?[-_]?api/i;
const CONSENT_SERVER_SIDE = /consent|cookie_?preferences|has_?consented|tracking_?allowed/i;
const CONSENT_RECORD = /(insert|upsert|create)[^;]{0,80}(consent|cookie_?preferences)|consent_?(log|records?|events?)|from\(["']consents?["']\)/i;
const SEARCH_TO_THIRD_PARTY = /(gtag\(\s*["']event["']\s*,\s*["']search["']|search_term|\b(track|capture|logEvent)\(\s*["'][^"']*search[^"']*["']\s*,\s*\{[^}]*(query|term|q)\b)/i;
const ATT = /NSUserTrackingUsageDescription|requestTrackingPermissionsAsync|expo-tracking-transparency|react-native-tracking-transparency|ATTrackingManager/;
const AD_SDKS = /(react-native-google-mobile-ads|react-native-fbsdk|react-native-fbsdk-next|@react-native-firebase\/analytics|appsflyer|adjust|branch|expo-ads|applovin|ironsource|unity-ads)/i;
const AD_ID = /com\.google\.android\.gms\.permission\.AD_ID|advertisingId|getAdvertisingId|IDFA/i;
const OPEN_TRACKING = /(openTracking|open_tracking|trackOpens|track_opens|TrackOpens)\s*[:=]\s*\{?\s*(enable\s*:\s*)?true|tracking\s*:\s*\{\s*opens?\s*:\s*true/i;
const CONSENT_EXPIRY = /(expires|maxAge|max-age|cookieExpiry|expiryDays|expiry)\s*[:=]\s*(\d+)/i;
const DNS_OPT_OUT = /do not sell|do-not-sell|opt[- ]out of (targeted|sale|sharing)|your privacy choices|limit the use/i;
const WITHDRAW = /(cookie (settings|preferences)|manage (cookies|consent)|privacy (settings|choices)|withdraw consent|showPreferences|renew\(\)|Cookiebot\.renew|openPreferences|\bunsubscribe\b)/i;
const SENSITIVE_FIELD = /(name|id)=["'](health|medical|diagnos\w*|condition|medication|religion|ethnicity|race|sexual_?orientation|sexuality|gender_?identity|political\w*|disabilit\w*|biometric\w*)["']/i;
const EXPLICIT_CONSENT = /explicit(ly)? consent|consent to (the )?(processing|use) of (my|your) (health|sensitive)|special category/i;
const EXTRA_FIELDS = /(name|id|autoComplete)=["'](dob|date_?of_?birth|birth_?date|bday|phone|tel|mobile|phone_?number|address|street|postcode|zip|street-address|address-line1|national_?id|gender)["']/gi;
const PUBLIC_DEFAULT = /(is_?public|visibility|public_?profile|profile_?visibility|share_?location|location_?sharing)\b\s*(boolean|text|varchar)?\s*(not null )?default\s*(true|'public'|"public")|(isPublic|is_public|visibility)\s*:\s*(true|["']public["'])\s*[,}]/i;
const BIOMETRIC_CONSENT = /biometric (consent|data (policy|retention))|consent to (facial|face|voice|biometric)/i;
const PUSH_ON_LOAD = /(useEffect\(\s*\(\)\s*=>\s*\{[^}]{0,200}(Notification\.requestPermission|requestPermissionsAsync|messaging\(\)\.requestPermission|OneSignal\.(Slidedown|Notifications)\.(promptPush|requestPermission))|componentDidMount\(\)\s*\{[^}]{0,200}requestPermission)/;

export const consentFlowsCheck: Check = {
  name: "consent-flows",
  ids: ["CKS-05", "CKS-07", "CKS-08", "CKS-11", "CKS-13", "CKS-17", "CKS-19", "CKS-21", "CKS-22", "CKS-23", "CKS-24", "CKS-26", "PRV-06", "PRV-07", "PRV-08", "PRV-27", "PRV-35", "MKT-21"],
  run(ctx) {
    const out: Finding[] = [];
    const files = code(ctx);
    const ui = uiFiles(ctx);
    const { vendors, hasConsentTool } = detectVendors(ctx);
    const trackers = vendors.filter((v) => ["analytics", "advertising", "session-replay"].includes(v.kind));
    const ads = vendors.filter((v) => v.kind === "advertising");
    const profile = detectProfile(ctx);

    if (hasConsentTool && trackers.length) {
      // CKS-05: consent tool set up without per-purpose categories.
      if (!files.some((f) => /consent|cookie/i.test(f.path + f.content.slice(0, 2000)) && CATEGORY_CONFIG.test(f.content))) {
        const tool = first(files, /cookieconsent|cookiebot|cookieyes|onetrust|klaro|react-cookie-consent|CookieConsent/i);
        out.push(issue("CKS-05", "Cookie banner has no separate choices", "Visitors should be able to accept analytics without accepting advertising, and so on. We couldn't find separate categories in your banner's setup.", "Set up categories in your consent tool (for example necessary, analytics, marketing) and only load each tool when its category is accepted.", tool));
      }
      // CKS-24: consent kept for more than about a year.
      const expiry = files.map((f) => ({ f, m: /cookie|consent/i.test(f.path + f.content.slice(0, 3000)) ? CONSENT_EXPIRY.exec(f.content) : null })).find((x) => x.m && Number(x.m[2]) > 400 && Number(x.m[2]) < 100000);
      if (expiry?.m) {
        out.push(issue("CKS-24", "Cookie consent is kept for too long", `The consent choice is stored for ${expiry.m[2]} days. Regulators expect you to ask again after about 6 to 12 months.`, "Set the consent cookie to expire after 6 to 12 months.", { file: expiry.f, index: expiry.m.index, match: expiry.m[0] }));
      }
      // CKS-11: no record that consent was given.
      if (!files.some((f) => CONSENT_RECORD.test(f.content))) {
        out.push(issue("CKS-11", "No record kept of cookie consent", "You need to be able to show that a visitor consented. Choices stored only in the visitor's browser can't prove that.", "Use a consent tool that logs consent (most paid plans do), or save an anonymous record of each choice with the time and banner version.", { path: "package.json" }));
      }
    }

    // CKS-07: Tag Manager loaded with no consent defaults set first.
    const gtm = first(files, GTM_SNIPPET);
    if (gtm && !files.some((f) => CONSENT_DEFAULT.test(f.content)) && !hasConsentTool) {
      out.push(issue("CKS-07", "Tag Manager loads before any consent is set", "Tag Manager fires whatever tags are in its container. With no consent defaults set before it loads, those tags run before the visitor chooses.", "Set gtag('consent', 'default', {...denied}) before Tag Manager loads, or load it only after consent, and use Consent Mode in your container.", gtm));
    }

    // CKS-08: server-side conversion tracking with no consent check.
    const serverTrack = serverFiles(ctx).find((f) => SERVER_TRACKING.test(f.content) && !CONSENT_SERVER_SIDE.test(f.content));
    if (serverTrack) {
      const m = SERVER_TRACKING.exec(serverTrack.content)!;
      out.push(issue("CKS-08", "Server-side tracking ignores the visitor's choice", "Your server sends events to an ad or analytics service without checking consent. Consent rules apply however the data is sent.", "Pass the visitor's consent choice to the server and only send events when they agreed.", { file: serverTrack, index: m.index, match: m[0] }));
    }

    // CKS-13: UK analytics exemption needs clear info and an easy opt-out.
    const analyticsOnly = trackers.length > 0 && trackers.every((v) => v.kind === "analytics");
    if (analyticsOnly && !hasConsentTool && !files.some((f) => /opt[- ]?out|optOut|opt_out_capturing|disable[_-]?tracking/i.test(f.content))) {
      out.push(issue("CKS-13", "Analytics with no consent and no opt-out", "The UK now lets some statistics cookies run without consent, but only with clear information and a simple, free way to opt out. We found neither.", "Either ask for consent, or explain the analytics in your cookie notice and add a one-click opt-out.", { path: "package.json" }));
    }

    // CKS-17: ad pixels on a health or other sensitive app.
    const healthy = files.find((f) => HEALTH_SIGNALS.test(f.content));
    if (ads.length && healthy) {
      out.push(issue("CKS-17", "Ad pixels on pages about health", `${ads.map((v) => v.name).join(", ")} runs on an app that deals with health topics. Ad pixels on these pages reveal sensitive interests and have led to large US settlements.`, "Remove ad pixels from health-related pages, or from the app entirely.", { file: healthy, index: 0 }));
    }

    // CKS-19: search terms sent to analytics or ad tools.
    const search = first(files, SEARCH_TO_THIRD_PARTY);
    if (search && trackers.length) {
      out.push(issue("CKS-19", "Search terms sent to a tracking service", "What people type into search can reveal health, money or personal details. Sending it to analytics or ad tools shares that.", "Don't send search terms to third parties, or only send broad categories.", search));
    }

    // CKS-21 and CKS-22: phone app tracking.
    const kind = appKind(ctx);
    const adSdk = [...Object.keys(ctx.packageJson?.dependencies ?? {})].find((d) => AD_SDKS.test(d));
    if (kind.ios && adSdk && !ctx.files.some((f) => ATT.test(f.content))) {
      out.push(issue("CKS-21", "iPhone app tracks without Apple's tracking prompt", `${adSdk} can track users across apps. Apple requires the App Tracking Transparency prompt first, and rejects apps that skip it.`, "Add expo-tracking-transparency (or the native ATTrackingManager), ask before tracking starts, and add NSUserTrackingUsageDescription.", { path: "package.json", evidence: adSdk }));
    }
    if (kind.android && (adSdk || ctx.files.some((f) => AD_ID.test(f.content))) && !hasConsentTool && !hasDep(ctx, /google-mobile-ads/, /usercentrics/, /didomi/, /onetrust/)) {
      out.push(issue("CKS-22", "Advertising ID read without consent", "Ad and attribution SDKs read the phone's advertising ID as soon as they start. Under UK and EU law that needs consent first.", "Start ad and attribution SDKs only after consent, using a consent tool such as Google's UMP SDK.", { path: "package.json", evidence: adSdk }));
    }

    // CKS-23: email open tracking switched on.
    const pixel = first(files, OPEN_TRACKING);
    if (pixel) {
      out.push(issue("CKS-23", "Marketing emails track opens", "Open tracking puts a hidden pixel in each email. UK and EU regulators treat it like a cookie, so it needs consent or at least clear disclosure.", "Turn off open tracking, or explain it when people sign up and offer a way to opt out.", pixel));
    }

    // CKS-26: US visitors and targeted ads need an opt-out.
    if (ads.length && !files.some((f) => DNS_OPT_OUT.test(f.content)) && !hasConsentTool) {
      out.push(issue("CKS-26", "No opt-out for targeted ads in the US", `${ads.map((v) => v.name).join(", ")} is used for ads. Most US state privacy laws give visitors the right to opt out of targeted advertising.`, "Add a \"Your privacy choices\" link that turns off ad tracking, and honour the Global Privacy Control signal.", { path: "package.json" }));
    }

    // PRV-06: consent can't be withdrawn as easily as it was given.
    if (hasConsentTool && !files.some((f) => WITHDRAW.test(f.content))) {
      out.push(issue("PRV-06", "No way to change your mind about consent", "People must be able to withdraw consent as easily as they gave it. We found no link to reopen cookie choices or turn off marketing.", "Add a \"Cookie settings\" link in the footer that reopens the banner, and an unsubscribe link in every marketing email.", { path: "package.json" }));
    }

    // PRV-07: sensitive fields collected with no explicit consent.
    const sensitive = first(ui, SENSITIVE_FIELD);
    if (sensitive && !files.some((f) => EXPLICIT_CONSENT.test(f.content)) && !EXPLICIT_CONSENT.test(legalText(ctx, "privacy"))) {
      out.push(issue("PRV-07", "Sensitive personal data collected without explicit consent", "A form asks for health, religion, ethnicity, sexuality or similar details. That's special category data and usually needs explicit consent.", "Add a separate, unticked consent box that says exactly what the data is used for, and only ask if the feature really needs it.", sensitive));
    }

    // PRV-08: forms asking for more than most features need.
    for (const f of ui) {
      const found = [...f.content.matchAll(EXTRA_FIELDS)].map((m) => m[2].toLowerCase());
      const signup = /sign ?up|register|create account|onboarding|join/i.test(f.path + f.content.slice(0, 4000));
      const distinct = [...new Set(found.map((x) => (/(dob|birth|bday)/.test(x) ? "date of birth" : /(phone|tel|mobile)/.test(x) ? "phone number" : /(address|street|postcode|zip)/.test(x) ? "address" : x)))];
      if (signup && distinct.length >= 2 && !profile.goods) {
        out.push(issue("PRV-08", "Sign-up asks for more than it needs", `This form asks for ${distinct.join(", ")}. Collect only what a feature actually uses, when it needs it.`, "Remove fields you don't use yet, or make them optional and ask later, when the feature needs them.", { file: f, index: f.content.search(EXTRA_FIELDS) }));
        break;
      }
    }

    // PRV-27: profiles, posts or location public by default.
    const pub = first([...files, ...ctx.files.filter((f) => /\.sql$/.test(f.path))], PUBLIC_DEFAULT);
    if (pub) {
      out.push(issue("PRV-27", "Profiles or posts are public by default", "Privacy by design means personal content should start private, with people choosing to share.", "Default profiles, posts and location sharing to private or friends-only, and let people opt in to public.", pub));
    }

    // PRV-35: face, voice or fingerprint data with no consent or retention schedule.
    if (profile.biometrics && !files.some((f) => BIOMETRIC_CONSENT.test(f.content)) && !BIOMETRIC_CONSENT.test(legalText(ctx, "privacy"))) {
      const b = first(files, /face ?id|facial|face-api|faceapi|voiceprint|biometric|liveness|selfie/i);
      out.push(issue("PRV-35", "Biometric data without written consent", "Illinois, Texas and Washington require written consent and a published retention schedule before collecting face, voice or fingerprint data. Illinois allows damages per person.", "Get explicit written consent before capture, publish how long you keep it (and when you delete it), and never sell it.", b));
    }

    // MKT-21: asking for push permission as soon as the app opens.
    const push = first(files, PUSH_ON_LOAD);
    if (push) {
      out.push(issue("MKT-21", "Push permission asked as soon as the app opens", "Marketing push notifications need opt-in, and asking before people know what they'll get leads to refusals and poor consent.", "Ask for push permission after an action that explains the benefit, and keep marketing pushes behind a separate setting.", push));
    }
    return out;
  },
};
