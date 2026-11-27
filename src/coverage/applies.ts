import type { AppProfile, Sector } from "./profile";

// Which of the 323 checks apply to an app, decided from its detected profile.
// Returns null when the check applies, or a plain reason when it doesn't.
// Markets: we assume the app can be used from the UK, EU and US, because a
// website is reachable from anywhere unless it blocks countries.

type Rule = (p: AppProfile) => string | null;

const need = (flag: keyof AppProfile, reason: string): Rule => (p) => (p[flag] ? null : reason);
const sector = (s: Sector, reason: string): Rule => (p) => (p.sectors.includes(s) ? null : reason);
const any = (...rules: Rule[]): Rule => (p) => (rules.some((r) => r(p) === null) ? null : rules[0](p));

const PAY = need("payments", "Your app doesn't take payments");
const SUB = need("subscriptions", "Your app doesn't sell subscriptions");
const EMAIL = need("email", "Your app doesn't send email");
const MARKETING = any(need("marketingEmail", "Your app doesn't send marketing emails"), need("email", ""));
const SMS = need("sms", "Your app doesn't send texts or WhatsApp messages");
const KIDS = need("kids", "Nothing suggests your app is aimed at children");
const UGC = need("ugc", "Users can't post or message each other in your app");
const AI = need("ai", "Your app doesn't use AI");
const CHAT = need("chatbot", "Your app has no AI chat feature");
const MOBILE = need("mobile", "Your app isn't a phone app");

const RULES: Record<string, Rule> = {
  // Privacy
  "PRV-17": (p) => (p.kids || p.biometrics || p.ai || p.sectors.some((s) => ["health", "finance", "credit", "hiring", "people-search", "data-broker"].includes(s)) ? null : "Nothing suggests high-risk processing (children, health, biometrics, AI or profiling)"),
  "PRV-07": any(sector("health", "Your app doesn't collect sensitive data such as health or biometrics"), need("biometrics", "")),
  "PRV-23": AI,
  "PRV-24": AI,
  "PRV-35": need("biometrics", "Your app doesn't collect face, voice or fingerprint data"),
  "PRV-37": sector("data-broker", "Your app doesn't trade data about people you don't deal with"),
  // Cookies and tracking
  "CKS-19": need("search", "Your site has no search box"),
  "CKS-21": MOBILE,
  "CKS-22": MOBILE,
  "CKS-23": MARKETING,
  // Legal and business info
  "LGL-04": PAY,
  "LGL-05": need("germany", "Your app doesn't target Germany or Austria"),
  "LGL-13": need("b2b", "Your app isn't sold to businesses"),
  "LGL-15": PAY,
  "LGL-16": need("multilingual", "Your app is in one language"),
  // Payments and consumer law
  ...Object.fromEntries(
    ["PAY-01", "PAY-02", "PAY-03", "PAY-04", "PAY-05", "PAY-06", "PAY-14", "PAY-17", "PAY-18", "PAY-19", "PAY-20", "PAY-21", "PAY-22", "PAY-23", "PAY-24", "PAY-28", "PAY-29", "PAY-30"].map((id) => [id, PAY]),
  ),
  ...Object.fromEntries(["PAY-07", "PAY-08", "PAY-09", "PAY-11", "PAY-12", "PAY-13"].map((id) => [id, SUB])),
  "PAY-10": need("trials", "Your app doesn't offer free trials"),
  "PAY-16": any(need("goods", "Your app doesn't show sale prices"), PAY),
  // Marketing
  ...Object.fromEntries(
    ["MKT-01", "MKT-02", "MKT-03", "MKT-04", "MKT-05", "MKT-06", "MKT-07", "MKT-08", "MKT-09", "MKT-10", "MKT-11", "MKT-14", "MKT-15", "MKT-16", "MKT-17", "MKT-18", "MKT-19", "MKT-20", "MKT-23"].map((id) => [id, EMAIL]),
  ),
  "MKT-03": () => null, // pre-ticked marketing boxes can appear on any signup form
  "MKT-12": SMS,
  "MKT-13": SMS,
  "MKT-21": need("push", "Your app doesn't send push notifications"),
  "MKT-22": need("calls", "Your app doesn't make phone calls"),
  // AI
  ...Object.fromEntries(
    ["AIX-01", "AIX-04", "AIX-06", "AIX-08", "AIX-13", "AIX-14", "AIX-15", "AIX-16", "AIX-19", "AIX-20", "AIX-21", "AIX-22", "AIX-23"].map((id) => [id, AI]),
  ),
  "AIX-02": need("aiMedia", "Your app doesn't generate images, audio or video"),
  "AIX-03": need("aiMedia", "Your app doesn't generate images, audio or video"),
  "AIX-05": need("biometrics", "Your app doesn't analyse faces, voices or emotions"),
  "AIX-07": need("aiMedia", "Your app doesn't generate images"),
  "AIX-09": need("companion", "Your app has no companion-style chatbot"),
  "AIX-10": CHAT,
  "AIX-11": CHAT,
  "AIX-12": CHAT,
  "AIX-17": sector("hiring", "Your app isn't used for hiring"),
  "AIX-18": need("aiMedia", "Your app doesn't generate voices or faces"),
  "AIX-24": need("trainsModels", "You don't train your own models"),
  // Security
  "AIS-01": AI,
  "AIS-02": AI,
  "SEC-29": any(need("software", "You don't sell downloadable software"), MOBILE),
  "SEC-33": sector("hardware", "You don't make connected devices"),
  // Accessibility
  "ACC-09": need("media", "Your site has no video or audio"),
  "ACC-18": need("pdfs", "Your site has no PDFs"),
  "ACC-19": MOBILE,
  "ACC-24": any(sector("government", "You don't sell to public bodies or schools"), sector("education", "")),
  // Children
  ...Object.fromEntries(
    ["KID-01", "KID-02", "KID-03", "KID-04", "KID-05", "KID-06", "KID-10", "KID-11", "KID-15", "KID-16", "KID-20"].map((id) => [id, KIDS]),
  ),
  "KID-14": need("adult", "Your app has no adult content"),
  "KID-12": (p) => (p.ugc || p.chatbot || p.search && p.accounts || p.kids ? null : "Your app has no user content, chat or search between users"),
  "KID-13": (p) => (p.ugc || p.chatbot || p.kids ? null : "Your app has no user content, chat or features aimed at children"),
  "KID-17": (p) => (p.kids && (p.payments || p.mobile) ? null : "Nothing suggests children can buy things in your app"),
  "KID-18": MOBILE,
  "KID-19": MOBILE,
  "KID-20": sector("education", "Your app isn't an education product"),
  // User content
  ...Object.fromEntries(
    ["UGC-01", "UGC-02", "UGC-03", "UGC-04", "UGC-05", "UGC-06", "UGC-07", "UGC-08", "UGC-09", "UGC-10", "UGC-11", "UGC-12", "UGC-14", "UGC-15", "UGC-16", "UGC-17", "UGC-19"].map((id) => [id, UGC]),
  ),
  "UGC-13": need("marketplace", "Your app isn't a marketplace"),
  "UGC-18": need("reviews", "Your site doesn't show reviews"),
  "UGC-20": need("marketplace", "Your app isn't a marketplace"),
  // IP and licensing
  "IPL-14": AI,
  "IPL-18": AI,
  // Sector rules
  "SCT-01": sector("health", "Your app doesn't handle health data"),
  "SCT-02": sector("health", "Your app doesn't handle health data"),
  "SCT-03": sector("health", "Your app doesn't handle health data"),
  "SCT-04": sector("health", "Your app doesn't give health advice"),
  "SCT-05": sector("health", "Your app makes no health claims"),
  "SCT-06": any(sector("finance", "Your app doesn't give financial advice or hold money"), sector("payments-money", "")),
  "SCT-07": any(sector("finance", "Your app doesn't promote investments or credit"), sector("credit", ""), sector("crypto", "")),
  "SCT-08": sector("payments-money", "Your app doesn't hold or move customers' money"),
  "SCT-09": any(sector("payments-money", "Your app doesn't hold or move money"), sector("crypto", "")),
  "SCT-10": PAY,
  "SCT-11": PAY,
  "SCT-12": sector("credit", "Your app doesn't offer pay-later or credit"),
  "SCT-13": sector("crypto", "Your app has no crypto features"),
  "SCT-14": sector("gambling", "Your app has no prize draws or betting"),
  "SCT-15": sector("legal", "Your app doesn't produce legal documents"),
  "SCT-16": sector("hiring", "Your app isn't used for hiring"),
  "SCT-17": sector("people-search", "Your app doesn't run background checks"),
  "SCT-18": sector("restricted", "Your app doesn't sell age-restricted products"),
  "SCT-19": sector("recording", "Your app doesn't record calls or meetings"),
  "SCT-20": need("goods", "You don't sell physical products"),
  "SCT-21": sector("government", "You don't sell to government or defence"),
  "SCT-22": sector("donations", "You don't collect donations"),
  "SCT-23": sector("travel", "You don't sell travel, tickets or lettings"),
  // App stores
  ...Object.fromEntries(
    Array.from({ length: 25 }, (_, i) => `APP-${String(i + 1).padStart(2, "0")}`).map((id) => [id, MOBILE]),
  ),
  "APP-24": () => null, // Google sign-in applies to websites too
  "APP-25": () => null, // builder and host terms apply to every app
  "APP-26": need("extension", "You don't make a browser extension"),
  // Security
  ...Object.fromEntries(["AIS-01", "AIS-02", "AIS-03", "AIS-04", "AIS-05", "AIS-06", "AIS-07", "AIS-08", "AIS-09", "CST-01", "CST-02", "CST-03", "CST-04", "CST-05", "CST-06"].map((id) => [id, AI])),
  ...Object.fromEntries(["PMT-01", "PMT-02", "PMT-03", "PMT-04", "PMT-05", "PMT-06", "PMT-07", "PMT-08", "PMT-09", "PMT-10", "PMT-11"].map((id) => [id, PAY])),
  "CST-07": any(need("accounts", "Your app has no sign-up"), PAY),
  "CST-08": EMAIL,
  "CST-09": SMS,
  "CST-22": any(PAY, AI),
  "CST-23": need("accounts", "Your app has no sign-in"),
  ...Object.fromEntries(["AUT-01", "AUT-02", "AUT-04", "AUT-05", "AUT-06", "AUT-07", "AUT-08", "AUT-09", "AUT-12", "AUT-13", "AUT-14", "AUT-15", "AUT-16", "AUT-18", "AUT-19", "ABU-01"].map((id) => [id, need("accounts", "Your app has no sign-in")])),
  "AUT-17": need("b2b", "Your app has no teams or invites"),
  "DAT-16": need("b2b", "Your app has no teams or organisations"),
  "ABU-06": need("email", "Your app doesn't send email"),
  "KEY-13": MOBILE,
};

/** Null when the check applies to this app, otherwise the reason it doesn't. */
export function notApplicableReason(id: string, profile: AppProfile): string | null {
  const rule = RULES[id];
  return rule ? rule(profile) : null;
}
