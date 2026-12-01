// BreachFlag scan server. Runs on Railway, separate from the website.
// It claims queued scans from the database one at a time, downloads the
// repository from GitHub, runs the checks and saves the results.

import * as Sentry from "@sentry/node";
import { sentryDsn, sentryOptions } from "@/lib/sentry-options";
import { createAdminClient } from "@/lib/supabase/admin";
import { runScan, UserFacingError, type ScanRow } from "./run-scan";
import { queueDailyScans } from "./watch";
import { sendWeeklyEmails } from "./notify";
import { runRegulationUpdates } from "./regulations";

// Error tracking with Sentry. Only unexpected errors are sent,
// tagged with the scan id, never repository contents.
Sentry.init(sentryOptions(sentryDsn(process.env.SENTRY_DSN)));
const report = (err: unknown, where: string, scanId?: string) =>
  Sentry.captureException(err, { tags: { where, ...(scanId ? { scan_id: scanId } : {}) } });

const POLL_MS = 3000;
const STUCK_AFTER_MINUTES = 15;

const db = createAdminClient();
let stopping = false;

function log(message: string, extra: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ time: new Date().toISOString(), message, ...extra }));
}

async function failStuckScans() {
  const cutoff = new Date(Date.now() - STUCK_AFTER_MINUTES * 60_000).toISOString();
  const { data } = await db
    .from("scans")
    .update({
      status: "failed",
      finished_at: new Date().toISOString(),
      summary: { error: "The scan took too long and was stopped. Please try again." },
    })
    .eq("status", "running")
    .lt("started_at", cutoff)
    .select("id");
  if (data?.length) log("marked stuck scans as failed", { count: data.length });
}

async function tick(): Promise<boolean> {
  const { data, error } = await db.rpc("claim_next_scan");
  if (error) {
    log("claim failed", { error: error.message });
    return false;
  }
  const scan = (data as ScanRow[] | null)?.[0];
  if (!scan) return false;

  const started = Date.now();
  log("scan started", { scanId: scan.id, repo: scan.target });
  try {
    await runScan(db, scan);
    log("scan finished", { scanId: scan.id, ms: Date.now() - started });
  } catch (err) {
    const userMessage =
      err instanceof UserFacingError
        ? err.message
        : "Something went wrong while scanning. Please try again.";
    log("scan failed", { scanId: scan.id, error: err instanceof Error ? err.message : String(err) });
    if (!(err instanceof UserFacingError)) report(err, "scan", scan.id);
    await db
      .from("scans")
      .update({ status: "failed", finished_at: new Date().toISOString(), summary: { error: userMessage } })
      .eq("id", scan.id);
  }
  return true;
}

async function main() {
  log("scan server started");
  let lastStuckCheck = 0;
  let lastWatch = 0;
  while (!stopping) {
    if (Date.now() - lastWatch > 15 * 60_000) {
      lastWatch = Date.now();
      await queueDailyScans(db)
        .then((n) => n && log("queued daily scans", { count: n }))
        .catch((e) => {
          log("daily watch failed", { error: String(e) });
          report(e, "daily-watch");
        });
      await sendWeeklyEmails(db)
        .then((n) => n && log("sent weekly emails", { count: n }))
        .catch((e) => {
          log("weekly email failed", { error: String(e) });
          report(e, "weekly-email");
        });
      // Runs at most once a day; the check lives in the database.
      await runRegulationUpdates(db)
        .then((n) => n && log("published rule changes", { count: n }))
        .catch((e) => {
          log("rule changes failed", { error: String(e) });
          report(e, "rule-changes");
        });
    }
    if (Date.now() - lastStuckCheck > 60_000) {
      await failStuckScans().catch((e) => {
        log("stuck check failed", { error: String(e) });
        report(e, "stuck-check");
      });
      lastStuckCheck = Date.now();
    }
    const didScan = await tick().catch((e) => {
      log("tick failed", { error: String(e) });
      report(e, "tick");
      return false;
    });
    if (!didScan) await new Promise((r) => setTimeout(r, POLL_MS));
  }
  log("scan server stopped");
  await Sentry.flush(2000);
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    stopping = true;
  });
}

main();
