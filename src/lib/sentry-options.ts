// Shared Sentry settings for the website (browser and server) and the scan
// server. Error tracking only: no session replay, no performance tracing, no
// personal data. Sentry stays off until a DSN is set.
//
// Website: NEXT_PUBLIC_SENTRY_DSN (Vercel). Scan server: SENTRY_DSN (Railway),
// which can be the same value.
import type { ErrorEvent } from "@sentry/nextjs";

/** Strips anything that could identify a person or leak a secret. */
export function scrub(event: ErrorEvent): ErrorEvent {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.headers;
    delete event.request.data;
    delete event.request.query_string;
    // Dashboard addresses contain GitHub usernames and repository names.
    if (event.request.url) event.request.url = event.request.url.replace(/(\/dashboard\/(app|scans)\/)[^?#]*/, "$1[redacted]").replace(/[?#].*$/, "");
  }
  return event;
}

export function sentryOptions(dsn: string | undefined) {
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrub,
  };
}
