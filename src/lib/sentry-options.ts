// Shared Sentry settings for the website (browser and server) and the scan
// server. Error tracking only: no session replay, no performance tracing, no
// personal data, and none of the user's code.
//
// On breachflag.com it uses BreachFlag's own Sentry project. A DSN is public
// (it can only send errors in), so it's fine in the code. Self-hosted copies
// send nothing unless they set SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN to their own.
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

export const BREACHFLAG_DSN = "https://912b03e26dfc56859176618933d158b5@o4512520986820608.ingest.de.sentry.io/4512521051045968";

/** True when this copy is breachflag.com itself, not someone's self-hosted copy. */
export function isBreachFlagCom(env: Record<string, string | undefined> = process.env): boolean {
  if (typeof window !== "undefined") return /(^|\.)breachflag\.com$/.test(window.location.hostname);
  return [env.SITE_URL, env.VERCEL_PROJECT_PRODUCTION_URL].some((u) => /(^|\/\/|\.)breachflag\.com\/?$/.test(u ?? ""));
}

/**
 * The DSN to use: an override if set, "off" to disable, BreachFlag's own on
 * breachflag.com, and nothing for self-hosted copies.
 */
export function sentryDsn(override: string | undefined, official = isBreachFlagCom()): string | undefined {
  if (override === "off") return undefined;
  return override || (official ? BREACHFLAG_DSN : undefined);
}

export function sentryOptions(dsn: string | undefined) {
  return {
    dsn,
    enabled: Boolean(dsn) && process.env.NODE_ENV !== "test",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    tracesSampleRate: 0,
    // Send as little as possible. Local variables are off too: in the scan
    // server they could hold the contents of a user's repository.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    beforeSend: scrub,
  };
}
