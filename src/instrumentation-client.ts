// Sentry error tracking in the browser. Errors only: no session replay and nothing stored on the device, so
// it needs no cookie consent. See src/lib/sentry-options.ts.
import * as Sentry from "@sentry/nextjs";
import { sentryDsn, sentryOptions } from "@/lib/sentry-options";

Sentry.init(sentryOptions(sentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN)));

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
