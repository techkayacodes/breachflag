// Topic pages at /guides/<slug>: the broader questions people search for,
// each linking to the checks that answer it. Same house style as
// check-guides.ts: plain English, no em dashes, never "this makes you compliant".

export type TopicGuide = {
  slug: string;
  title: string;
  description: string;
  intro: string[];
  /** Grouped checks, each group with a short lead-in. */
  sections: { heading: string; body: string; checks: string[] }[];
};

export const TOPIC_GUIDES: TopicGuide[] = [
  {
    slug: "lovable-security-and-gdpr-checklist",
    title: "Lovable security and GDPR checklist",
    description: "What to check before you launch an app built with Lovable: Supabase rules, leaked keys, cookie consent, privacy policy and account deletion.",
    intro: [
      "Lovable gets an app working fast, but working isn't the same as safe to launch. Most Lovable apps run on Supabase, so the biggest risks are database rules, keys and the legal basics that AI builders tend to skip.",
      "Here are the checks that matter most for a Lovable app, roughly in the order to fix them.",
    ],
    sections: [
      { heading: "Lock down the database", body: "Your Supabase anon key is public by design. Row level security is what keeps strangers out of your tables.", checks: ["DAT-01", "DAT-02", "DAT-06", "KEY-06"] },
      { heading: "Keep keys out of the browser", body: "Keys pasted into components or public environment variables end up in your site's code.", checks: ["KEY-01", "KEY-04", "CST-01"] },
      { heading: "Cover the legal basics", body: "If you have UK or EU users, these are the issues most likely to cause complaints.", checks: ["PRV-01", "CKS-01", "PRV-11", "PAY-05"] },
    ],
  },
  {
    slug: "base44-security-and-gdpr-checklist",
    title: "Base44 security and GDPR checklist",
    description: "What to check before you launch an app built with Base44: who can see your data, API keys, AI costs, privacy policy and cookie consent.",
    intro: [
      "Base44 handles hosting and the database for you, which removes a lot of setup. It doesn't decide who should see which data, what your privacy policy says, or how your AI features are paid for. That part is still yours.",
      "These are the checks worth running on any Base44 app before you share it widely.",
    ],
    sections: [
      { heading: "Make sure users only see their own data", body: "Check that records are tied to their owner and that changing an ID doesn't reveal someone else's.", checks: ["DAT-09", "DAT-10", "PMT-03"] },
      { heading: "Protect your keys and AI budget", body: "Integrations and AI features are easy to add and easy to leave open.", checks: ["KEY-01", "CST-01", "CST-02"] },
      { heading: "Cover the legal basics", body: "The same rules apply whichever tool built the app.", checks: ["PRV-01", "PRV-22", "CKS-02", "AIX-01"] },
    ],
  },
  {
    slug: "supabase-row-level-security-checker",
    title: "Supabase row level security checker",
    description: "Check your Supabase project for tables with RLS off, policies set to true, public buckets and service role keys in the browser.",
    intro: [
      "Supabase gives every app a public anon key. That is fine, as long as row level security (RLS) is on and the policies actually restrict access. When they don't, anyone can query your tables straight from the browser.",
      "BreachFlag reads your migrations and code and flags these issues, with a fix for each one.",
    ],
    sections: [
      { heading: "Row level security", body: "The most common and most serious Supabase issues.", checks: ["DAT-01", "DAT-02", "DAT-03", "DAT-05"] },
      { heading: "Keys and functions", body: "Ways to skip RLS entirely.", checks: ["KEY-06", "DAT-04", "DAT-22"] },
      { heading: "Storage and realtime", body: "Data that leaks outside your tables.", checks: ["DAT-06", "DAT-07"] },
    ],
  },
  {
    slug: "is-my-ai-app-gdpr-compliant",
    title: "Is my AI-built app GDPR compliant?",
    description: "The GDPR issues that come up most in apps built with AI tools: privacy policies, cookie consent, AI providers, deletion and data breaches.",
    intro: [
      "No scanner can tell you an app is GDPR compliant. That depends on things only you know, like why you collect data and how long you keep it. What a scanner can do is find the problems that are visible in your code and live site, which in AI-built apps are usually the same handful.",
      "If you have users in the UK or EU, start with these. BreachFlag runs automated checks and isn't legal advice; for full assurance, speak to a lawyer.",
    ],
    sections: [
      { heading: "Tell people what you do", body: "Transparency is the foundation of GDPR, and template policies rarely match the app.", checks: ["PRV-01", "PRV-03", "PRV-22"] },
      { heading: "Ask before tracking", body: "Cookie consent is the issue regulators and complainants find first.", checks: ["CKS-01", "CKS-03", "CKS-06"] },
      { heading: "Respect people's rights", body: "Users can ask to see, take or delete their data.", checks: ["PRV-11", "PRV-18"] },
      { heading: "Keep data secure", body: "GDPR also requires security. An open database is a data breach.", checks: ["DAT-01", "DAT-09", "KEY-01"] },
    ],
  },
  {
    slug: "cookie-consent-checker",
    title: "Cookie consent checker for AI-built apps",
    description: "Check whether your trackers wait for consent, your banner has a fair Reject button and Reject actually works. UK and EU rules explained.",
    intro: [
      "AI tools add analytics and pixels in seconds, but rarely wire them to a consent banner. In the UK and EU, non-essential cookies and similar tracking need consent first, and refusing has to be as easy as accepting.",
      "BreachFlag's full scan visits your live site like a real visitor, records what loads before and after you click, and flags these issues.",
    ],
    sections: [
      { heading: "Before consent", body: "Nothing non-essential should run until the visitor chooses.", checks: ["CKS-01", "CKS-02"] },
      { heading: "The banner itself", body: "A fair choice, not a nudge.", checks: ["CKS-03", "CKS-06"] },
      { heading: "Recording tools", body: "Session replay and heatmaps carry extra risk.", checks: ["CKS-15"] },
    ],
  },
  {
    slug: "leaked-api-keys-checker",
    title: "Leaked API key checker",
    description: "Find API keys exposed in your front-end code, public env variables, .env files and Git history, and learn how to rotate them safely.",
    intro: [
      "Leaked keys are the fastest way for an AI-built app to cost you money. Bots scan public repositories and live sites constantly, and a working OpenAI or Stripe key can be abused within hours.",
      "Run npx breachflag in your app's folder to check your code for free, or run a full scan to check your Git history and live site too.",
    ],
    sections: [
      { heading: "In your code", body: "Where keys most often end up by mistake.", checks: ["KEY-01", "KEY-04", "KEY-07", "KEY-06"] },
      { heading: "In your history", body: "Deleted isn't gone.", checks: ["KEY-02"] },
      { heading: "Keys that cost money", body: "Open AI endpoints are a leak even when the key itself is hidden.", checks: ["CST-01", "CST-02"] },
    ],
  },
  {
    slug: "vibe-coding-security-checklist",
    title: "Vibe coding security checklist",
    description: "The security issues AI coding tools most often leave in apps built with Cursor, Claude Code, Bolt, Lovable and Base44, and how to fix each one.",
    intro: [
      "AI coding tools write code that works, then move on. They don't stop to ask who else can call that endpoint, read that table or see that key. These are the issues that show up again and again in vibe-coded apps.",
      "Every item links to a fix you can paste into your coding assistant.",
    ],
    sections: [
      { heading: "Data", body: "Who can read what.", checks: ["DAT-01", "DAT-09", "DAT-10", "DAT-13"] },
      { heading: "Secrets", body: "Keys that end up in the wrong place.", checks: ["KEY-01", "KEY-04", "KEY-07"] },
      { heading: "Sign-in", body: "The front door.", checks: ["AUT-02", "AUT-10"] },
      { heading: "Money", body: "Payments and costs.", checks: ["PMT-01", "PMT-03", "CST-01"] },
    ],
  },
];

const BY_SLUG = new Map(TOPIC_GUIDES.map((g) => [g.slug, g]));

export function topicBySlug(slug: string): TopicGuide | undefined {
  return BY_SLUG.get(slug);
}
