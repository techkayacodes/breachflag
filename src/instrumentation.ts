// Runs once when the website's server starts. Sets up Sentry error tracking
// (BreachFlag's Sentry project). See src/lib/sentry-options.ts.
import * as Sentry from "@sentry/nextjs";
import { sentryDsn, sentryOptions } from "@/lib/sentry-options";

export function register() {
  Sentry.init(sentryOptions(sentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN)));
}

// Errors from server components, server actions, route handlers and the proxy.
export const onRequestError = Sentry.captureRequestError;
