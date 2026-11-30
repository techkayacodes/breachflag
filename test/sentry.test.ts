import assert from "node:assert/strict";
import { test } from "node:test";
import { BREACHFLAG_DSN, isBreachFlagCom, scrub, sentryDsn, sentryOptions } from "../src/lib/sentry-options";

test("sentry: off without a DSN, and never sends personal data", () => {
  assert.equal(sentryDsn(undefined, true), BREACHFLAG_DSN, "breachflag.com uses BreachFlag's project");
  assert.equal(sentryDsn(undefined, false), undefined, "self-hosted copies send nothing by default");
  assert.equal(sentryDsn("off", true), undefined);
  assert.ok(isBreachFlagCom({ SITE_URL: "https://breachflag.com" }));
  assert.ok(isBreachFlagCom({ VERCEL_PROJECT_PRODUCTION_URL: "breachflag.com" }));
  assert.ok(!isBreachFlagCom({ SITE_URL: "https://scanner.example.com" }));
  assert.ok(!isBreachFlagCom({ SITE_URL: "https://notbreachflag.com" }));
  assert.equal(sentryDsn("https://k@o1.ingest.sentry.io/1"), "https://k@o1.ingest.sentry.io/1");
  assert.equal(sentryOptions(undefined).enabled, false);
  const opts = sentryOptions("x").dataCollection;
  assert.equal(opts.userInfo, false);
  assert.equal(opts.stackFrameVariables, false, "never sends local variables, which could hold repo contents");
  const event = scrub({
    type: undefined,
    user: { id: "u1", email: "a@b.com" },
    request: {
      url: "https://breachflag.com/dashboard/app/sam/habit-app/issues?status=saved",
      cookies: { session: "secret" },
      headers: { cookie: "x" },
      query_string: "status=saved",
    },
  });
  assert.equal(event.user, undefined);
  assert.equal(event.request?.cookies, undefined);
  assert.equal(event.request?.headers, undefined);
  assert.equal(event.request?.url, "https://breachflag.com/dashboard/app/[redacted]");
  assert.ok(!JSON.stringify(event).includes("habit-app"));
});
