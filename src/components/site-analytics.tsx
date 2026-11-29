"use client";

import { Analytics } from "@vercel/analytics/next";

// Cookieless page counts (Vercel Web Analytics). Signed-in pages are left out:
// their addresses contain GitHub usernames and repository names.
const PRIVATE = /^\/(dashboard|auth|login)(\/|$)/;

export function SiteAnalytics() {
  return (
    <Analytics
      beforeSend={(event) => {
        const url = new URL(event.url);
        if (PRIVATE.test(url.pathname)) return null;
        url.search = "";
        return { ...event, url: url.toString() };
      }}
    />
  );
}
