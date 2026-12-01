import type { NextConfig } from "next";
import { CHECK_GUIDES } from "./src/lib/check-guides";

// Content Security Policy: where the site may load scripts, styles, images
// and connections from. Next.js and the theme use small inline scripts and
// styles, so those are allowed; everything else is limited to BreachFlag
// itself, Sentry (error reports) and GitHub avatars. Development needs eval.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://avatars.githubusercontent.com",
  "font-src 'self'",
  "connect-src 'self' https://*.ingest.de.sentry.io https://*.ingest.sentry.io https://*.supabase.co wss://*.supabase.co",
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://github.com https://checkout.stripe.com https://billing.stripe.com",
  "upgrade-insecure-requests",
].join("; ");

// Security headers on every response (BreachFlag checks SEC-09 and SEC-10).
const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // Written-up checks live at a keyword address; their ID addresses
  // (/checks/KEY-01 or /checks/key-01) forward there permanently.
  async redirects() {
    return CHECK_GUIDES.flatMap((g) =>
      [g.id, g.id.toLowerCase()].map((id) => ({ source: `/checks/${id}`, destination: `/checks/${g.slug}`, permanent: true })),
    );
  },
  async rewrites() {
    return [{ source: "/.well-known/security.txt", destination: "/api/security-txt" }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
