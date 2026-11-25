import { isCodeFile, stripNonCode } from "../files";
import type { RepoContext } from "../types";

// Third-party services we can recognise in code. Used by several checks and
// returned with the scan so the report can list vendors.

export type Vendor = {
  name: string;
  kind: "analytics" | "advertising" | "session-replay" | "ai" | "payments";
  /** Words a privacy policy would use to name this vendor. */
  policyNames: string[];
  /** npm packages that mean the vendor is in use (import or dependency). */
  packages?: string[];
  /** Script URLs or calls that only appear when the vendor is in use. */
  patterns: RegExp[];
};

export const VENDORS: Vendor[] = [
  { name: "Google Analytics / Tag Manager", packages: ["react-ga", "react-ga4"], kind: "analytics", policyNames: ["google analytics", "google tag manager", "google"], patterns: [/googletagmanager\.com/, /\bgtag\s*\(\s*['"](?:js|config|event)['"]/, /google-analytics\.com/, /<GoogleAnalytics\b/, /<GoogleTagManager\b/] },
  { name: "Meta Pixel", packages: ["react-facebook-pixel"], kind: "advertising", policyNames: ["meta", "facebook"], patterns: [/connect\.facebook\.net/, /\bfbq\s*\(/] },
  { name: "TikTok Pixel", kind: "advertising", policyNames: ["tiktok"], patterns: [/analytics\.tiktok\.com/, /\bttq\.(load|page|track)\b/] },
  { name: "LinkedIn Insight Tag", kind: "advertising", policyNames: ["linkedin"], patterns: [/snap\.licdn\.com/, /_linkedin_partner_id/] },
  { name: "Hotjar", packages: ["@hotjar/browser", "react-hotjar"], kind: "session-replay", policyNames: ["hotjar"], patterns: [/static\.hotjar\.com/, /\bhj\s*\(\s*['"]/] },
  { name: "Microsoft Clarity", packages: ["@microsoft/clarity"], kind: "session-replay", policyNames: ["clarity", "microsoft"], patterns: [/clarity\.ms/] },
  { name: "FullStory", packages: ["@fullstory/browser", "@fullstory/react"], kind: "session-replay", policyNames: ["fullstory"], patterns: [/fullstory\.com/] },
  { name: "LogRocket", packages: ["logrocket"], kind: "session-replay", policyNames: ["logrocket"], patterns: [/cdn\.logr-in\.com/] },
  { name: "PostHog", packages: ["posthog-js", "posthog-node"], kind: "analytics", policyNames: ["posthog"], patterns: [/posthog\.com/] },
  { name: "Mixpanel", packages: ["mixpanel-browser", "mixpanel"], kind: "analytics", policyNames: ["mixpanel"], patterns: [/cdn\.mxpnl\.com/] },
  { name: "Segment", packages: ["@segment/analytics-next", "analytics-node"], kind: "analytics", policyNames: ["segment"], patterns: [/cdn\.segment\.com/] },
  { name: "Amplitude", packages: ["@amplitude/analytics-browser", "@amplitude/analytics-node"], kind: "analytics", policyNames: ["amplitude"], patterns: [/cdn\.amplitude\.com/] },
  { name: "OpenAI", packages: ["openai", "@ai-sdk/openai"], kind: "ai", policyNames: ["openai"], patterns: [/api\.openai\.com/] },
  { name: "Anthropic", packages: ["@anthropic-ai/sdk", "@ai-sdk/anthropic"], kind: "ai", policyNames: ["anthropic", "claude"], patterns: [/api\.anthropic\.com/] },
  { name: "Google Gemini", packages: ["@google/generative-ai", "@google/genai", "@ai-sdk/google"], kind: "ai", policyNames: ["google", "gemini"], patterns: [/generativelanguage\.googleapis\.com/] },
  { name: "Stripe", packages: ["stripe", "@stripe/stripe-js", "@stripe/react-stripe-js"], kind: "payments", policyNames: ["stripe"], patterns: [/js\.stripe\.com/] },
];

const CONSENT_TOOLS = [
  /cookieconsent/i, /cookiebot/i, /cookieyes/i, /onetrust/i, /termly/i, /klaro/i,
  /iubenda/i, /usercentrics/i, /react-cookie-consent/i, /consentmanager/i,
  /@c15t\//i, /cookie-?consent/i, /cookie-?banner/i, /gtag\s*\(\s*['"]consent['"]/,
];

export type Detected = { vendors: Vendor[]; hasConsentTool: boolean };

function importsPackage(content: string, pkg: string): boolean {
  const esc = pkg.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return new RegExp(`(?:from\\s*|require\\(\\s*|import\\(\\s*|import\\s+)["']${esc}(?:/[^"']*)?["']`).test(content);
}

export function detectVendors(ctx: RepoContext): Detected {
  const deps = new Set([
    ...Object.keys(ctx.packageJson?.dependencies ?? {}),
    ...Object.keys(ctx.packageJson?.devDependencies ?? {}),
  ]);
  const code = ctx.files
    .filter((f) => isCodeFile(f.path))
    .map((f) => stripNonCode(f.content));
  const vendors = VENDORS.filter(
    (v) =>
      (v.packages ?? []).some((p) => deps.has(p) || code.some((c) => importsPackage(c, p))) ||
      code.some((c) => v.patterns.some((p) => p.test(c))),
  );
  const hasConsentTool =
    [...deps].some((d) => CONSENT_TOOLS.some((p) => p.test(d))) ||
    code.some((c) => CONSENT_TOOLS.some((p) => p.test(c)));
  return { vendors, hasConsentTool };
}

/** Text of files that look like a privacy policy page, lower-cased. */
export function privacyPolicyText(ctx: RepoContext): string | undefined {
  const files = ctx.files.filter((f) =>
    /privacy/i.test(f.path) && /\.(tsx?|jsx?|vue|svelte|astro|html?|mdx?)$/i.test(f.path),
  );
  if (files.length === 0) return undefined;
  return files.map((f) => f.content).join("\n").toLowerCase();
}
