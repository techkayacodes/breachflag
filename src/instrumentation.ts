// Runs once when the website's server starts. Sets up Sentry error tracking
// (off until NEXT_PUBLIC_SENTRY_DSN is set). See src/lib/sentry-options.ts.
import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

export function register() {
  Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN));
}

// Errors from server components, server actions, route handlers and the proxy.
export const onRequestError = Sentry.captureRequestError;
