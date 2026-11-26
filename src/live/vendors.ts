// Third-party hosts we recognise in a page's network traffic.

export type HostVendor = {
  name: string;
  kind: "analytics" | "advertising" | "session-replay" | "embed" | "chat" | "fonts";
  /** Words a privacy policy would use to name this vendor. */
  policyNames: string[];
  hosts: RegExp;
};

export const HOST_VENDORS: HostVendor[] = [
  { name: "Google Analytics", kind: "analytics", policyNames: ["google analytics", "google"], hosts: /(^|\.)(google-analytics\.com|analytics\.google\.com)$/ },
  { name: "Google Tag Manager", kind: "analytics", policyNames: ["google tag manager", "google"], hosts: /(^|\.)googletagmanager\.com$/ },
  { name: "Google Ads", kind: "advertising", policyNames: ["google ads", "google", "doubleclick"], hosts: /(^|\.)(doubleclick\.net|googleadservices\.com|googlesyndication\.com)$/ },
  { name: "Meta Pixel", kind: "advertising", policyNames: ["meta", "facebook"], hosts: /(^|\.)(connect\.facebook\.net|facebook\.com)$/ },
  { name: "TikTok Pixel", kind: "advertising", policyNames: ["tiktok"], hosts: /(^|\.)(analytics\.tiktok\.com|tiktok\.com)$/ },
  { name: "LinkedIn Insight", kind: "advertising", policyNames: ["linkedin"], hosts: /(^|\.)(snap\.licdn\.com|px\.ads\.linkedin\.com)$/ },
  { name: "Microsoft Ads", kind: "advertising", policyNames: ["microsoft", "bing"], hosts: /(^|\.)bat\.bing\.com$/ },
  { name: "Pinterest Tag", kind: "advertising", policyNames: ["pinterest"], hosts: /(^|\.)ct\.pinterest\.com$/ },
  { name: "X (Twitter) Ads", kind: "advertising", policyNames: ["twitter", " x "], hosts: /(^|\.)(static\.ads-twitter\.com|analytics\.twitter\.com)$/ },
  { name: "Reddit Pixel", kind: "advertising", policyNames: ["reddit"], hosts: /(^|\.)alb\.reddit\.com$/ },
  { name: "Hotjar", kind: "session-replay", policyNames: ["hotjar"], hosts: /(^|\.)hotjar\.(com|io)$/ },
  { name: "Microsoft Clarity", kind: "session-replay", policyNames: ["clarity", "microsoft"], hosts: /(^|\.)clarity\.ms$/ },
  { name: "FullStory", kind: "session-replay", policyNames: ["fullstory"], hosts: /(^|\.)fullstory\.com$/ },
  { name: "LogRocket", kind: "session-replay", policyNames: ["logrocket"], hosts: /(^|\.)(lr-ingest\.(io|com)|logr-in\.com|lr-in-prod\.com)$/ },
  { name: "PostHog", kind: "analytics", policyNames: ["posthog"], hosts: /(^|\.)posthog\.com$/ },
  { name: "Mixpanel", kind: "analytics", policyNames: ["mixpanel"], hosts: /(^|\.)(mixpanel\.com|mxpnl\.com)$/ },
  { name: "Segment", kind: "analytics", policyNames: ["segment"], hosts: /(^|\.)(segment\.com|segment\.io)$/ },
  { name: "Amplitude", kind: "analytics", policyNames: ["amplitude"], hosts: /(^|\.)amplitude\.com$/ },
  { name: "Intercom", kind: "chat", policyNames: ["intercom"], hosts: /(^|\.)(intercom\.io|intercomcdn\.com)$/ },
  { name: "Crisp", kind: "chat", policyNames: ["crisp"], hosts: /(^|\.)crisp\.chat$/ },
  { name: "Tawk.to", kind: "chat", policyNames: ["tawk"], hosts: /(^|\.)tawk\.to$/ },
  { name: "YouTube", kind: "embed", policyNames: ["youtube", "google"], hosts: /(^|\.)(youtube\.com|ytimg\.com)$/ },
  { name: "Google Maps", kind: "embed", policyNames: ["google maps", "google"], hosts: /(^|\.)maps\.(googleapis|gstatic)\.com$/ },
  { name: "Vimeo", kind: "embed", policyNames: ["vimeo"], hosts: /(^|\.)(vimeo\.com|vimeocdn\.com)$/ },
  { name: "Google Fonts", kind: "fonts", policyNames: ["google fonts", "google"], hosts: /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/ },
];

/** Cookie names set by common trackers. */
export const TRACKING_COOKIES =
  /^(_ga|_ga_\w+|_gid|_gat\w*|_gcl_\w+|_fbp|_fbc|_ttp|_tt_\w+|li_\w+|lidc|_uet\w+|_clck|_clsk|_hj\w+|ajs_\w+|mp_\w+|amp_\w+|ph_\w+|_pin_unauth|_rdt_uuid|IDE|test_cookie)$/;

/** Accessibility overlay widgets, which don't make a site accessible. */
export const OVERLAY_HOSTS = /(^|\.)(acsbapp\.com|accessibe\.com|userway\.org|audioeye\.com|equalweb\.com|nagich\.co\.il|maxaccess\.io|user1st\.info)$/;

/** Builder and hosting domains where email and DNS settings aren't the customer's. */
export const SHARED_HOSTS =
  /\.(lovable\.app|lovableproject\.com|base44\.app|vercel\.app|netlify\.app|bolt\.new|replit\.app|repl\.co|pages\.dev|github\.io|onrender\.com|railway\.app|up\.railway\.app|web\.app|firebaseapp\.com|fly\.dev|herokuapp\.com|framer\.website|webflow\.io|wixsite\.com|squarespace\.com)$/;

export function vendorFor(host: string): HostVendor | undefined {
  return HOST_VENDORS.find((v) => v.hosts.test(host));
}
