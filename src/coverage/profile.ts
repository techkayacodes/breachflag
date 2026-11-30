import { appKind, code, hasDep, CHILD_SIGNALS, HEALTH_SIGNALS } from "@/scanner/checks/helpers";
import { detectVendors } from "@/scanner/checks/detect";
import type { RepoContext } from "@/scanner/types";

// What the app does, worked out from its code (and live pages, when we have
// them). This replaces the old questionnaire: it decides which of the 323
// checks apply. When in doubt we assume a check applies, because a check that
// runs and finds nothing is better than a rule silently skipped.

export type AppProfile = {
  payments: boolean;
  subscriptions: boolean;
  trials: boolean;
  /** Sells physical goods (cart, shipping). */
  goods: boolean;
  /** Users can post, comment, review or message each other. */
  ugc: boolean;
  marketplace: boolean;
  reviews: boolean;
  /** Signals the app is aimed at children. */
  kids: boolean;
  /** Adult or harmful-to-children content. */
  adult: boolean;
  ai: boolean;
  /** A conversational AI (chat) feature. */
  chatbot: boolean;
  /** Companion, friend or relationship-style chatbot. */
  companion: boolean;
  /** Generates images, audio, video or voices. */
  aiMedia: boolean;
  /** Fine-tunes or trains models. */
  trainsModels: boolean;
  /** Sends any email from code. */
  email: boolean;
  /** Has a newsletter or marketing email signup. */
  marketingEmail: boolean;
  sms: boolean;
  calls: boolean;
  push: boolean;
  mobile: boolean;
  extension: boolean;
  /** Installable software or downloads (desktop app, CLI, binary releases). */
  software: boolean;
  /** Sold to businesses (teams, workspaces, seats). */
  b2b: boolean;
  /** German or Austrian audience (German language files, .de domain). */
  germany: boolean;
  /** Has more than one site language. */
  multilingual: boolean;
  biometrics: boolean;
  /** Search box on the site. */
  search: boolean;
  /** Offers downloadable PDFs. */
  pdfs: boolean;
  /** Embeds video or audio. */
  media: boolean;
  /** Sign-in exists. */
  accounts: boolean;
  /** Sector flags. */
  sectors: Sector[];
};

export type Sector =
  | "health"
  | "finance"
  | "credit"
  | "crypto"
  | "payments-money"
  | "hiring"
  | "legal"
  | "gambling"
  | "restricted"
  | "education"
  | "government"
  | "donations"
  | "travel"
  | "recording"
  | "people-search"
  | "data-broker"
  | "hardware";

const T = (re: RegExp) => re;

const SIGNALS = {
  subscription: T(/\bmode\s*:\s*['"]subscription['"]|\bsubscriptions?\.(create|update|retrieve)\b|\binterval\s*:\s*['"](month|year)['"]|\/(month|mo|year|yr)\b|\bper month\b|\bmonthly plan\b|\bbilled (monthly|annually|yearly)\b|\brecurring\b/i),
  trial: T(/\bfree trial\b|\btrial_period_days\b|\btrial_end\b|\b\d+[- ]day trial\b/i),
  goods: T(/\bshipping (address|rates?|cost)\b|\badd to (cart|basket)\b|\binventory\b|\bsku\b|\bshopify\b|\bdelivery address\b/i),
  ugc: T(/\b(create|insert|add)_?(posts?|comments?|replies|reply|reviews?|threads?)\b|\.insert\([^;\n]{0,40}\b(posts?|comments?|replies|reviews?|messages?|threads?)\b|\bfrom\(['"](posts|comments|messages|reviews|threads|replies|chats?)['"]\)|create table[^(]*\b(posts|comments|messages|reviews|threads|replies|chats?)\b|\b(CommentForm|PostComposer|MessageInput|ChatRoom|ReviewForm)\b/i),
  marketplace: T(/\bmarketplace\b|\bbecome a seller\b|\bseller (dashboard|onboarding|profile)\b|\bstripe connect\b|\baccounts\.create\(|\bconnected account\b/i),
  reviews: T(/\b(reviews?|ratings?|testimonials?)\b[^\n]{0,40}\b(stars?|rating)\b|\bReviewForm\b|create table[^(]*\breviews\b/i),
  adult: T(/\b(nsfw|18\+ only|adult content|porn|explicit content|onlyfans)\b/i),
  // A system prompt alone isn't a chatbot (apps use one to summarise or review
  // text), and "your AI assistant" usually means the visitor's own coding tool.
  chatbot: T(/\bchat\.completions\b|\bmessages\.create\b|\buseChat\b|\bstreamText\b|\bChatbot\b|\bchat with (our |the )?(ai|assistant|bot)\b|\b(our|ask the|ask our) AI assistant\b/i),
  companion: T(/\b(ai (girlfriend|boyfriend|friend|companion|partner))\b|\bcompanion\b[^\n]{0,30}\b(chat|ai|bot)\b|\bvirtual (girlfriend|boyfriend|friend)\b/i),
  aiMedia: T(/\bimages\.generate\b|\bdall-?e\b|\bstability(-ai)?\b|\breplicate\.run\b|\bfal\.(run|subscribe)\b|\belevenlabs\b|\btext[- ]to[- ](speech|image|video)\b|\bvoice clon|\bmidjourney\b|\bflux\b[^\n]{0,20}\bmodel\b|\bimage generat/i),
  trains: T(/\bfine[_-]?tun(e|ing)\b|\bfine_tuning\.jobs\b|\btrain(ing)? (a|our|the|your) (own )?model\b|\btraining data\b/i),
  newsletter: T(/\bnewsletter\b|\bsubscribe to (our )?(updates|emails|list)\b|\bjoin (the |our )?(waitlist|mailing list)\b|\bmailing list\b|\baudiences?\.(create|contacts)\b|\bcontacts\.create\b|\blists\/[^\s'"]+\/members\b/i),
  calls: T(/\bcalls\.create\b|\btwiml\b|\bVoiceResponse\b|\boutbound call/i),
  b2b: T(/\b(per seat|seats?\b[^\n]{0,20}\bplan|invite (your )?team|team members?|workspaces?|organi[sz]ations? settings|for (businesses|teams|agencies)|SSO|SAML)\b/i),
  germanyDomain: T(/https?:\/\/[^\s'"/]+\.(de|at)\b/i),
  biometrics: T(/\b(face ?id|facial recognition|face detection|faceapi|face-api|voiceprint|fingerprint (scan|auth)|biometric|liveness check|selfie verification)\b/i),
  search: T(/type=["']search["']|\bplaceholder=["'][^"']*search|\brole=["']search["']|\bSearchBar\b|\b\?q=/i),
  pdf: T(/\.pdf['"\s)]/i),
  media: T(/<video\b|<audio\b|youtube\.com\/embed|youtube-nocookie\.com|player\.vimeo\.com|\bReactPlayer\b/i),
  accounts: T(/\bauth\.(signUp|signInWith\w*|signIn)\b|\bsignIn\(|\bnext-auth\b|\b@clerk\/|\bfirebase\/auth\b|\bcreateUserWithEmailAndPassword\b|\blogin\b/i),
  software: T(/\belectron\b|\btauri\b|\bpkg\b[^\n]{0,20}\bbinary\b|\b\.(dmg|exe|msi|AppImage)\b/i),
};

const SECTORS: [Sector, RegExp][] = [
  ["health", HEALTH_SIGNALS],
  ["finance", /\b(invest(ing|ment)s?|portfolio|stocks?|trading|financial advice|wealth management|pension|insurance (quote|policy))\b/i],
  ["credit", /\b(loans?|lending|borrow(ing)?|credit (line|limit|score)|buy now,? pay later|bnpl|instal?lments?|klarna|afterpay)\b/i],
  ["crypto", /\b(crypto(currency)?|bitcoin|ethereum|web3|wallet ?connect|wagmi|ethers\.js|solana|nft|token sale)\b/i],
  ["payments-money", /\b(e-?wallet|money transfer|send money|top[- ]up balance|payouts? to users|escrow|hold(ing)? (client|customer) (funds|money))\b/i],
  ["hiring", /\b(applicants?|candidates?|recruit(ing|ment)|job applications?|resume screening|cv screening|applicant tracking|hiring pipeline)\b/i],
  ["legal", /\b(legal advice|contract generator|generate (a )?(contract|will|nda|lease)|will writing|legal documents?)\b/i],
  ["gambling", /\b(raffle|lottery|prize draw|sweepstakes?|betting|casino|slot machine|loot box|wager)\b/i],
  ["restricted", /\b(alcohol|beer|wine shop|spirits|vapes?|e-?cigarettes?|cbd|nicotine|supplements?|pharmacy|prescription medicines?)\b/i],
  ["education", /\b(students?|classroom|teachers?|school district|homework|pupils?|lesson plans?)\b/i],
  ["government", /\b(government|public sector|council services|defen[cs]e (contract|procurement)|g-?cloud)\b/i],
  ["donations", /\b(donat(e|ion|ions)|fundrais(ing|er)|charity|gift aid)\b/i],
  ["travel", /\b(holiday packages?|flight booking|hotel booking|tour packages?|book (a|your) (trip|stay|room)|event tickets?|lettings?|tenants?)\b/i],
  ["recording", /\b(record(ing)? (calls|meetings|conversations)|call recording|meeting (notes|recorder|transcri)|transcribe (calls|meetings))\b/i],
  ["people-search", /\b(background checks?|people search|tenant screening|find anyone|reverse phone lookup)\b/i],
  ["data-broker", /\b(lead lists?|contact database|b2b data|enrich(ment)? (api|data)|scrape (emails|contacts|profiles))\b/i],
  ["hardware", /\b(firmware|iot device|bluetooth (device|pairing)|esp32|arduino|raspberry pi)\b/i],
];

/** Detects what the app does from its code and, optionally, live page text. */
export function detectProfile(ctx: RepoContext, liveText = ""): AppProfile {
  const files = code(ctx);
  const text = [
    ...files.map((f) => f.content),
    ...ctx.files.filter((f) => /\.(mdx?|html?|json)$/i.test(f.path) && !/package-lock|node_modules/.test(f.path)).map((f) => f.content),
    liveText,
  ].join("\n");
  const has = (re: RegExp) => re.test(text);
  const vendors = detectVendors(ctx).vendors;
  const kind = appKind(ctx);

  const payments =
    vendors.some((v) => v.kind === "payments") ||
    hasDep(ctx, /^@?paddle/, /lemonsqueezy/, /^@paypal\//, "react-native-purchases", "@revenuecat/purchases-js", /^braintree/) ||
    /\b(checkout|pricing|buy now|add to cart)\b/i.test(text) && /£|\$|€\s?\d/.test(text);
  const ai =
    vendors.some((v) => v.kind === "ai") ||
    hasDep(ctx, "ai", /^@ai-sdk\//, /^langchain|^@langchain\//, "replicate", /^@fal-ai\//, "groq-sdk", "@mistralai/mistralai", "cohere-ai", /elevenlabs/);
  const email =
    hasDep(ctx, "resend", "nodemailer", /^@sendgrid\//, "postmark", "mailgun.js", /^@mailchimp\//, "@react-email/components", "loops", /^@getbrevo|sib-api/, "@aws-sdk/client-ses", "convertkit", "klaviyo-api") ||
    /\bresend\.emails\.send\b|\bsendMail\(|\bsgMail\.send\b/.test(text);
  const sms = hasDep(ctx, "twilio", "messagebird", "@vonage/server-sdk", "plivo") || /\bmessages\.create\(\s*\{[^}]*\bto\s*:/.test(text) && /twilio|whatsapp/i.test(text);
  const push =
    hasDep(ctx, "expo-notifications", "@react-native-firebase/messaging", "onesignal-node", "react-onesignal", "web-push", "@notifee/react-native") ||
    /\bPushManager\b|\bNotification\.requestPermission\b|\bfirebase\/messaging\b/.test(text);
  const localeFiles = ctx.allPaths.filter((p) => /(^|\/)(locales?|i18n|lang|messages|translations)\/[^/]*\b([a-z]{2})(-[A-Z]{2})?\.(json|ya?ml|ts|js)$/i.test(p));
  const germanLocale = localeFiles.some((p) => /\/de(-[A-Z]{2})?\.|\/de\//i.test(p));

  return {
    payments,
    subscriptions: payments && has(SIGNALS.subscription),
    trials: payments && has(SIGNALS.trial),
    goods: has(SIGNALS.goods),
    ugc: has(SIGNALS.ugc),
    marketplace: has(SIGNALS.marketplace),
    reviews: has(SIGNALS.reviews),
    kids: CHILD_SIGNALS.test(text),
    adult: has(SIGNALS.adult),
    ai,
    chatbot: ai && has(SIGNALS.chatbot),
    companion: ai && has(SIGNALS.companion),
    aiMedia: has(SIGNALS.aiMedia),
    trainsModels: has(SIGNALS.trains),
    email,
    marketingEmail: email && has(SIGNALS.newsletter) || has(SIGNALS.newsletter) && /<form|onSubmit|action=/.test(text),
    sms,
    calls: sms && has(SIGNALS.calls),
    push,
    mobile: kind.mobile,
    extension: kind.extension,
    software: has(SIGNALS.software) && hasDep(ctx, "electron", "@tauri-apps/api", "@tauri-apps/cli"),
    b2b: has(SIGNALS.b2b),
    germany: germanLocale || has(SIGNALS.germanyDomain) && /impressum|deutsch/i.test(text),
    multilingual: new Set(localeFiles.map((p) => p.replace(/^.*\/([a-z]{2})(-[A-Z]{2})?\..*$/i, "$1").toLowerCase())).size > 1,
    biometrics: has(SIGNALS.biometrics),
    search: has(SIGNALS.search),
    pdfs: ctx.allPaths.some((p) => /\.pdf$/i.test(p)) || has(SIGNALS.pdf),
    media: has(SIGNALS.media) || ctx.allPaths.some((p) => /\.(mp4|webm|mov|mp3|wav)$/i.test(p)),
    accounts: has(SIGNALS.accounts),
    sectors: SECTORS.filter(([, re]) => re.test(text)).map(([s]) => s),
  };
}

/** Combines what the code and the live site say: a feature seen in either counts. */
export function mergeProfiles(a: AppProfile, b: AppProfile): AppProfile {
  const out = { ...a } as Record<string, unknown>;
  for (const [k, v] of Object.entries(b)) {
    if (typeof v === "boolean") out[k] = Boolean(out[k]) || v;
  }
  out.sectors = [...new Set([...a.sectors, ...b.sectors])];
  return out as AppProfile;
}
