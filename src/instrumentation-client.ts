// Sentry error tracking in the browser (off until NEXT_PUBLIC_SENTRY_DSN is
// set). Errors only: no session replay and nothing stored on the device, so
// it needs no cookie consent. See src/lib/sentry-options.ts.
import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

Sentry.init(sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN));

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
