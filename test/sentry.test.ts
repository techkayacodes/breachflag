import assert from "node:assert/strict";
import { test } from "node:test";
import { scrub, sentryOptions } from "../src/lib/sentry-options";

test("sentry: off without a DSN, and never sends personal data", () => {
  assert.equal(sentryOptions(undefined).enabled, false);
  assert.equal(sentryOptions("https://key@o1.ingest.sentry.io/1").enabled, true);
  assert.equal(sentryOptions("x").sendDefaultPii, false);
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
