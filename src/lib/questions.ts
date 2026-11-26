import type { Finding } from "@/scanner/types";

// The owner questionnaire. Step 1 describes the app; step 2 asks only the
// follow-ups that apply. Answers become findings (source "questions") and
// hide checks that don't apply, such as US-only rules for an app with no US users.

export type Answers = Record<string, string | string[]>;

export type Question = {
  id: string;
  step: 1 | 2;
  text: string;
  hint?: string;
  multi?: boolean;
  options: { value: string; label: string }[];
  /** Only ask when this returns true. */
  when?: (a: Answers) => boolean;
};

const YES_NO_UNSURE = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "unsure", label: "Not sure" },
];

const has = (a: Answers, id: string, value: string) => {
  const v = a[id];
  return Array.isArray(v) ? v.includes(value) : v === value;
};
const ukOrEu = (a: Answers) => has(a, "where", "uk") || has(a, "where", "eu");
const kidsPossible = (a: Answers) => has(a, "kids", "aimed") || has(a, "kids", "possible");

export const QUESTIONS: Question[] = [
  // Step 1: about the app
  {
    id: "where",
    step: 1,
    multi: true,
    text: "Where are your users?",
    hint: "Tick all that apply. If anyone can sign up from anywhere, tick all three.",
    options: [
      { value: "uk", label: "UK" },
      { value: "eu", label: "EU" },
      { value: "us", label: "US" },
      { value: "other", label: "Elsewhere" },
    ],
  },
  {
    id: "based",
    step: 1,
    text: "Where is your business based?",
    options: [
      { value: "uk", label: "UK" },
      { value: "eu", label: "EU" },
      { value: "us", label: "US" },
      { value: "other", label: "Elsewhere" },
    ],
  },
  {
    id: "charge",
    step: 1,
    text: "Do you charge users?",
    options: [
      { value: "subscription", label: "Yes, a subscription" },
      { value: "oneoff", label: "Yes, one-off payments" },
      { value: "no", label: "No, it's free" },
    ],
  },
  {
    id: "ugc",
    step: 1,
    text: "Can users post content or message each other?",
    hint: "Posts, comments, reviews, chat between users, shared files.",
    options: YES_NO_UNSURE.slice(0, 2),
  },
  {
    id: "kids",
    step: 1,
    text: "Could under-18s use your app?",
    options: [
      { value: "aimed", label: "Yes, it's aimed at them" },
      { value: "possible", label: "Possibly, it isn't age-restricted" },
      { value: "no", label: "No, it's 18+ and checked" },
    ],
  },
  {
    id: "marketing",
    step: 1,
    multi: true,
    text: "Do you send marketing?",
    options: [
      { value: "email", label: "Emails" },
      { value: "sms", label: "Texts or WhatsApp" },
      { value: "none", label: "No marketing" },
    ],
  },
  {
    id: "ai",
    step: 1,
    text: "Does your app use AI on users' data?",
    hint: "For example sending their text, files or answers to OpenAI, Anthropic or Google.",
    options: YES_NO_UNSURE.slice(0, 2),
  },
  {
    id: "sector",
    step: 1,
    multi: true,
    text: "Does your app do any of these?",
    options: [
      { value: "health", label: "Health, fitness or wellbeing advice" },
      { value: "money", label: "Money, payments, lending or investing" },
      { value: "hiring", label: "Hiring or screening people" },
      { value: "legal", label: "Legal documents or advice" },
      { value: "prizes", label: "Prize draws, betting or gambling" },
      { value: "restricted", label: "Sells age-restricted products" },
      { value: "none", label: "None of these" },
    ],
  },

  // Step 2: follow-ups
  { id: "dpa", step: 2, text: "Have you accepted a data processing agreement (DPA) with each service that handles your users' data?", hint: "Hosting, database, email, analytics, AI. Most offer one to accept in their settings or legal pages.", options: YES_NO_UNSURE, when: ukOrEu },
  { id: "breach", step: 2, text: "If your data leaked, do you know who you'd tell and how fast?", hint: "Under UK and EU law: the regulator within 72 hours, and affected users without delay.", options: YES_NO_UNSURE },
  { id: "ropa", step: 2, text: "Do you keep a simple list of what personal data you hold, why, and who you share it with?", options: YES_NO_UNSURE, when: ukOrEu },
  { id: "backups", step: 2, text: "Do you have database backups, and have you tried restoring one?", options: YES_NO_UNSURE },
  { id: "mfa", step: 2, text: "Do all your admin accounts (GitHub, hosting, database, Stripe) use two-factor sign-in, with no shared logins?", options: YES_NO_UNSURE },
  {
    id: "builders",
    step: 2,
    text: "Did anyone else build part of the app?",
    options: [
      { value: "just_me", label: "No, just me" },
      { value: "signed", label: "Yes, and they've signed their rights over" },
      { value: "unsigned", label: "Yes, nothing signed" },
    ],
  },
  { id: "employer", step: 2, text: "Did you build any of it during work hours or on an employer's laptop?", options: YES_NO_UNSURE },
  { id: "renewal_reminder", step: 2, text: "Do you email customers before an annual or long renewal?", options: YES_NO_UNSURE, when: (a) => has(a, "charge", "subscription") },
  { id: "refund_14", step: 2, text: "When someone cancels within 14 days, do you refund them within 14 days?", options: YES_NO_UNSURE, when: (a) => !has(a, "charge", "no") && ukOrEu(a) },
  { id: "price_notice", step: 2, text: "Do you warn existing customers before a price rise?", options: YES_NO_UNSURE, when: (a) => has(a, "charge", "subscription") },
  { id: "optin", step: 2, text: "Did everyone on your email list sign up themselves? No bought, scraped or imported lists.", options: YES_NO_UNSURE, when: (a) => has(a, "marketing", "email") },
  { id: "unsub", step: 2, text: "Are unsubscribes processed within 2 days and kept so people aren't re-added later?", options: YES_NO_UNSURE, when: (a) => has(a, "marketing", "email") },
  { id: "sms_consent", step: 2, text: "Did each person agree in writing to receive marketing texts or WhatsApp messages?", options: YES_NO_UNSURE, when: (a) => has(a, "marketing", "sms") },
  { id: "ugc_risk", step: 2, text: "Have you written an illegal content risk assessment for your app?", hint: "Required by the UK Online Safety Act for services where users can share content.", options: YES_NO_UNSURE, when: (a) => has(a, "ugc", "yes") && has(a, "where", "uk") },
  { id: "ugc_takedown", step: 2, text: "Do you have a process to remove illegal content quickly once it's reported?", options: YES_NO_UNSURE, when: (a) => has(a, "ugc", "yes") },
  { id: "ugc_owner", step: 2, text: "Is one named person responsible for online safety?", options: YES_NO_UNSURE, when: (a) => has(a, "ugc", "yes") && has(a, "where", "uk") },
  { id: "kids_assessment", step: 2, text: "Have you done a children's risk assessment for your app?", hint: "The UK Children's Code and Online Safety Act expect one for services children are likely to use.", options: YES_NO_UNSURE, when: kidsPossible },
  { id: "kids_sharing", step: 2, text: "Is any data from under-18s shared with advertising or AI companies?", options: YES_NO_UNSURE, when: kidsPossible },
  { id: "ai_training", step: 2, text: "Do you use users' data to train or fine-tune AI models?", options: YES_NO_UNSURE, when: (a) => has(a, "ai", "yes") },
  { id: "ai_settings", step: 2, text: "Have you turned off training on your data in your AI provider's settings, and checked their usage policy allows what your app does?", options: YES_NO_UNSURE, when: (a) => has(a, "ai", "yes") },
  { id: "ai_decisions", step: 2, text: "Does the AI make decisions about people (approving, rejecting, scoring) without a human checking?", options: YES_NO_UNSURE, when: (a) => has(a, "ai", "yes") },
];

export const STEP1_IDS = QUESTIONS.filter((q) => q.step === 1).map((q) => q.id);

export function step1Complete(a: Answers): boolean {
  return STEP1_IDS.every((id) => {
    const v = a[id];
    return Array.isArray(v) ? v.length > 0 : Boolean(v);
  });
}

export function step2Questions(a: Answers): Question[] {
  return QUESTIONS.filter((q) => q.step === 2 && (!q.when || q.when(a)));
}

type Rule = {
  id: string;
  checkIds: string[];
  /** Returns a finding when the answer points to a problem. */
  check: (a: Answers) => Finding | null;
};

const no = (a: Answers, id: string) => a[id] === "no" || a[id] === "unsure";
const unsureNote = (a: Answers, id: string) =>
  a[id] === "unsure" ? " You said you're not sure, so it's worth checking." : "";

const RULES: Rule[] = [
  { id: "dpa", checkIds: ["PRV-13"], check: (a) => (no(a, "dpa") ? { checkId: "PRV-13", severity: "high", title: "No data processing agreements with your suppliers", detail: `Every service that handles your users' data on your behalf needs a data processing agreement with you.${unsureNote(a, "dpa")}`, fix: "Accept the DPA each provider offers (Supabase, Vercel, your email and analytics tools, your AI provider usually have one in their settings or legal pages) and keep a copy." } : null) },
  { id: "breach", checkIds: ["PRV-21"], check: (a) => (no(a, "breach") ? { checkId: "PRV-21", severity: "high", title: "No plan for a data breach", detail: `If personal data leaks you have 72 hours to tell the regulator, and must tell affected users if they're at high risk.${unsureNote(a, "breach")}`, fix: "Write a one-page plan: how you'd notice, who decides, how to report to the ICO (or your EU regulator), how you'd email users, and keep a log of every incident, even small ones." } : null) },
  { id: "ropa", checkIds: ["PRV-16"], check: (a) => (no(a, "ropa") ? { checkId: "PRV-16", severity: "med", title: "No record of the personal data you hold", detail: `UK and EU law expect a record of what personal data you process, why, and who receives it.${unsureNote(a, "ropa")}`, fix: "Make a simple table: each type of data, why you hold it, the lawful basis, who you share it with, and how long you keep it. The ICO has a free template." } : null) },
  { id: "backups", checkIds: ["SEC-25"], check: (a) => (no(a, "backups") ? { checkId: "SEC-25", severity: "med", title: "Backups missing or never tested", detail: `Without working backups, one bad migration or deleted table loses your users' data for good.${unsureNote(a, "backups")}`, fix: "Turn on daily backups in your database provider (Supabase Pro includes them) and try restoring one to a test project." } : null) },
  { id: "mfa", checkIds: ["SEC-08", "SEC-27"], check: (a) => (no(a, "mfa") ? { checkId: "SEC-08", severity: "med", title: "Admin accounts without two-factor sign-in", detail: `If someone gets the password to your GitHub, database or hosting account, they get all your users' data.${unsureNote(a, "mfa")}`, fix: "Turn on two-factor sign-in for GitHub, your host, database, Stripe and email provider. Give each person their own login, and remove anyone who no longer works on the app." } : null) },
  { id: "builders", checkIds: ["IPL-12"], check: (a) => (a.builders === "unsigned" ? { checkId: "IPL-12", severity: "med", title: "Others' work on the app isn't signed over to you", detail: "Freelancers, agencies and co-founders own the copyright in what they made unless they've signed it over. That can block a sale or investment later.", fix: "Get a short IP assignment signed by everyone who contributed, assigning their work to you or your company." } : null) },
  { id: "employer", checkIds: ["IPL-13"], check: (a) => (a.employer === "yes" || a.employer === "unsure" ? { checkId: "IPL-13", severity: "med", title: "Your employer may have a claim to the app", detail: "Employment contracts often give the employer rights over things made during work hours or on work equipment, and sometimes over related work done anytime.", fix: "Check your employment contract's intellectual property clause. If it's unclear, ask your employer to confirm in writing that they have no claim to the app." } : null) },
  { id: "renewal_reminder", checkIds: ["PAY-11", "PAY-13"], check: (a) => (no(a, "renewal_reminder") ? { checkId: "PAY-11", severity: "med", title: "No reminder before renewals", detail: "Customers should be reminded before an annual or long renewal. The UK's new subscription rules will require reminders and a summary of terms.", fix: "Email customers 7 to 30 days before each annual renewal with the date, price and a link to cancel." } : null) },
  { id: "refund_14", checkIds: ["PAY-19"], check: (a) => (no(a, "refund_14") ? { checkId: "PAY-19", severity: "med", title: "Refunds after cancelling may be late", detail: "When a UK or EU consumer cancels within the 14-day period, you must refund them within 14 days.", fix: "Set up refunds through your payment provider as soon as a cancellation comes in, and keep a record of the dates." } : null) },
  { id: "price_notice", checkIds: ["PAY-12"], check: (a) => (no(a, "price_notice") ? { checkId: "PAY-12", severity: "med", title: "Price rises without notice", detail: "Raising prices for existing subscribers without clear advance notice, and a chance to cancel, can breach consumer law.", fix: "Give at least 30 days' notice by email before a price rise, and let people cancel before it applies." } : null) },
  { id: "optin", checkIds: ["MKT-01", "MKT-09"], check: (a) => (no(a, "optin") ? { checkId: "MKT-01", severity: "high", title: "Marketing to people who didn't opt in", detail: `Emailing people who didn't sign up themselves breaks UK and EU marketing law. Bought or scraped lists are the most common cause of fines.${unsureNote(a, "optin")}`, fix: "Only email people who opted in (or your existing customers, with an opt-out offered each time). Delete bought or scraped contacts." } : null) },
  { id: "unsub", checkIds: ["MKT-05", "MKT-19"], check: (a) => (no(a, "unsub") ? { checkId: "MKT-05", severity: "med", title: "Unsubscribes may not be honoured in time", detail: "Gmail and Yahoo expect unsubscribes processed within 2 days, US law within 10 business days, and unsubscribed people must never be re-added.", fix: "Use your email tool's built-in unsubscribe handling and keep a suppression list that's checked before every import." } : null) },
  { id: "sms_consent", checkIds: ["MKT-12"], check: (a) => (no(a, "sms_consent") ? { checkId: "MKT-12", severity: "high", title: "Marketing texts without written consent", detail: "Marketing texts and WhatsApp messages need prior consent, and in the US prior written consent, with large penalties per message.", fix: "Only text people who ticked a box agreeing to marketing texts, keep a record of when, and include STOP to opt out." } : null) },
  { id: "ugc_risk", checkIds: ["UGC-01", "UGC-02"], check: (a) => (no(a, "ugc_risk") ? { checkId: "UGC-01", severity: "high", title: "No illegal content risk assessment", detail: "UK services where users can share content must assess the risk of illegal content and keep the assessment up to date.", fix: "Use Ofcom's free risk assessment guidance to write one, and review it yearly or before big changes." } : null) },
  { id: "ugc_takedown", checkIds: ["UGC-04"], check: (a) => (no(a, "ugc_takedown") ? { checkId: "UGC-04", severity: "high", title: "No process to remove illegal content", detail: "Once illegal content is reported, you must be able to review and remove it quickly.", fix: "Decide who reviews reports, how fast, and how removals are recorded. Make sure an admin can delete any post or account." } : null) },
  { id: "ugc_owner", checkIds: ["UGC-06"], check: (a) => (no(a, "ugc_owner") ? { checkId: "UGC-06", severity: "med", title: "No one named as responsible for online safety", detail: "Ofcom expects a named person accountable for online safety duties.", fix: "Name the person (for a solo founder, that's you) in your internal records and risk assessment." } : null) },
  { id: "kids_assessment", checkIds: ["KID-13", "KID-11"], check: (a) => (no(a, "kids_assessment") ? { checkId: "KID-13", severity: "high", title: "No children's risk assessment", detail: "UK services likely to be used by children need a children's risk assessment and a data protection impact assessment.", fix: "Follow the ICO Children's Code self-assessment and Ofcom's children's risk assessment guidance, then apply high-privacy defaults for under-18s." } : null) },
  { id: "kids_sharing", checkIds: ["KID-03"], check: (a) => (a.kids_sharing === "yes" || a.kids_sharing === "unsure" ? { checkId: "KID-03", severity: "high", title: "Children's data shared with ad or AI companies", detail: "Sharing children's data for advertising or AI training needs separate parental consent in the US, and is very hard to justify under UK and EU law.", fix: "Stop sharing children's data with ad and AI companies, or switch off training and advertising features for under-18s." } : null) },
  { id: "ai_training", checkIds: ["PRV-23", "AIX-20"], check: (a) => (a.ai_training === "yes" ? { checkId: "PRV-23", severity: "med", title: "Users' data used to train AI", detail: "Training on users' data needs a clear notice, a lawful basis and usually a way to opt out. Some US states require the privacy notice to say so.", fix: "Say so in your privacy policy, offer an opt-out, and remove personal details before training." } : null) },
  { id: "ai_settings", checkIds: ["AIX-15", "AIX-16"], check: (a) => (no(a, "ai_settings") ? { checkId: "AIX-16", severity: "med", title: "AI provider settings not checked", detail: "Your users' data goes to your AI provider. Their default settings and usage policy decide whether it's kept or used for training, and whether your use is allowed at all.", fix: "Turn off data retention and training where your provider allows it, accept their DPA, and read their usage policy for your use case." } : null) },
  { id: "ai_decisions", checkIds: ["PRV-24", "AIX-08"], check: (a) => (a.ai_decisions === "yes" ? { checkId: "PRV-24", severity: "med", title: "AI decides about people with no human check", detail: "Decisions with significant effects made only by automation need an explanation and a way to ask a human to review them, and some uses count as high-risk under the EU AI Act.", fix: "Add a human review step for rejections or significant decisions, explain how decisions are made, and offer a way to contest them." } : null) },
  { id: "sector", checkIds: ["SCT-04", "SCT-06", "SCT-08", "SCT-16", "SCT-15", "SCT-14", "SCT-18"], check: () => null },
];

const SECTOR: Record<string, Finding> = {
  health: { checkId: "SCT-04", severity: "high", title: "Check whether your app counts as a medical device", detail: "Software that diagnoses, monitors or recommends treatment can be regulated as a medical device in the UK and EU, and health data has extra protection everywhere.", fix: "Read the MHRA guidance on software as a medical device. Keep wellbeing features clearly non-medical, and get explicit consent for health data." },
  money: { checkId: "SCT-06", severity: "high", title: "Check whether you need financial authorisation", detail: "Giving investment advice, arranging credit or insurance, or holding customers' money usually needs FCA authorisation or a licensed partner.", fix: "Use a licensed payments or banking partner for any money movement, avoid personalised advice, and check the FCA perimeter guidance." },
  hiring: { checkId: "SCT-16", severity: "med", title: "Hiring tools carry extra rules", detail: "Tools that rank or reject candidates are high-risk under the EU AI Act, and some US cities require bias audits and candidate notices.", fix: "Keep a human in every rejection decision, tell candidates when automated tools are used, and test for bias." },
  legal: { checkId: "SCT-15", severity: "med", title: "Legal documents need careful wording", detail: "Presenting generated documents or answers as a lawyer's work can be a reserved activity or misleading.", fix: "Say clearly that the app isn't a law firm and doesn't give legal advice, and suggest a solicitor for anything important." },
  prizes: { checkId: "SCT-14", severity: "high", title: "Prize draws and betting need a licence or a free route", detail: "Paid-entry prize draws, betting and casino-style mechanics need a Gambling Commission licence unless there's a genuinely free entry route.", fix: "Add a free entry route with equal chance of winning, or remove the paid element, or get advice on licensing." },
  restricted: { checkId: "SCT-18", severity: "high", title: "Age-restricted products need age checks", detail: "Selling alcohol, vapes, CBD, supplements or medicines online needs age verification and sometimes a licence.", fix: "Add age verification at checkout and delivery, and check the licensing rules for each product." },
};

/** All baseline IDs the questionnaire can report. */
export const QUESTION_CHECK_IDS = [...new Set(RULES.flatMap((r) => r.checkIds))];

/** Findings from the answers. */
export function questionFindings(a: Answers): Finding[] {
  const asked = new Set(step2Questions(a).map((q) => q.id));
  const out: Finding[] = [];
  for (const rule of RULES) {
    if (rule.id === "sector") continue;
    if (!asked.has(rule.id) || !a[rule.id]) continue;
    const f = rule.check(a);
    if (f) out.push(f);
  }
  const sectors = Array.isArray(a.sector) ? a.sector : [];
  for (const s of sectors) if (SECTOR[s]) out.push(SECTOR[s]);
  return out;
}

/** Check IDs that don't apply given the answers, hidden from the report. */
export function notApplicable(a: Answers): Set<string> {
  const hide = new Set<string>();
  if (!has(a, "where", "us") && Array.isArray(a.where) && a.where.length > 0) {
    for (const id of ["PRV-29", "PRV-30", "CKS-18"]) hide.add(id);
  }
  if (has(a, "charge", "no")) for (const id of ["LGL-10", "PAY-03", "PAY-22"]) hide.add(id);
  if (has(a, "marketing", "none")) for (const id of ["MKT-04", "MKT-06", "MKT-15", "MKT-14"]) hide.add(id);
  if (has(a, "kids", "no")) for (const id of ["KID-02", "APP-16"]) hide.add(id);
  return hide;
}
