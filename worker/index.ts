// BreachFlag scan server. Runs on Railway, separate from the website.
// It claims queued scans from the database one at a time, downloads the
// repository from GitHub, runs the checks and saves the results.

import { createAdminClient } from "@/lib/supabase/admin";
import { runScan, UserFacingError, type ScanRow } from "./run-scan";
import { queueDailyScans } from "./watch";
import { sendWeeklyEmails } from "./notify";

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
        .catch((e) => log("daily watch failed", { error: String(e) }));
      await sendWeeklyEmails(db)
        .then((n) => n && log("sent weekly emails", { count: n }))
        .catch((e) => log("weekly email failed", { error: String(e) }));
    }
    if (Date.now() - lastStuckCheck > 60_000) {
      await failStuckScans().catch((e) => log("stuck check failed", { error: String(e) }));
      lastStuckCheck = Date.now();
    }
    const didScan = await tick().catch((e) => {
      log("tick failed", { error: String(e) });
      return false;
    });
    if (!didScan) await new Promise((r) => setTimeout(r, POLL_MS));
  }
  log("scan server stopped");
}

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    stopping = true;
  });
}

main();
