import type { SupabaseClient } from "@supabase/supabase-js";

// Writes the steps of a running scan to scans.progress, so the scan page can
// show what's happening as it happens. Writes are throttled and never throw:
// progress is a nicety, it must never break a scan.

export type Step = { label: string; status: "running" | "done" | "skipped"; detail?: string; found?: number };

export class Progress {
  private steps: Step[] = [];
  private timer: NodeJS.Timeout | null = null;
  private pending = false;
  private last = 0;

  constructor(
    private db: SupabaseClient | null,
    private scanId: string,
    private minGapMs = 700,
  ) {}

  get all(): Step[] {
    return this.steps.map((s) => ({ ...s }));
  }

  /** Starts a step (finishing any step still running). */
  start(label: string, detail?: string): void {
    this.finishRunning();
    this.steps.push({ label, status: "running", detail });
    this.flush();
  }

  /** Finishes the current step. */
  done(detail?: string, found?: number): void {
    const cur = this.current();
    if (!cur) return;
    cur.status = "done";
    if (detail !== undefined) cur.detail = detail;
    if (found !== undefined) cur.found = found;
    this.flush();
  }

  /** A whole step at once, already finished. */
  add(label: string, detail?: string, found?: number): void {
    this.finishRunning();
    this.steps.push({ label, status: "done", detail, found });
    this.flush();
  }

  skip(label: string, detail: string): void {
    this.finishRunning();
    this.steps.push({ label, status: "skipped", detail });
    this.flush();
  }

  /** Writes now and waits; used at the end. */
  async settle(): Promise<void> {
    this.finishRunning();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.write();
  }

  private current(): Step | undefined {
    const last = this.steps[this.steps.length - 1];
    return last?.status === "running" ? last : undefined;
  }

  private finishRunning(): void {
    const cur = this.current();
    if (cur) cur.status = "done";
  }

  private flush(): void {
    if (!this.db) return;
    const wait = Math.max(0, this.minGapMs - (Date.now() - this.last));
    if (this.timer) {
      this.pending = true;
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.write().then(() => {
        if (this.pending) {
          this.pending = false;
          this.flush();
        }
      });
    }, wait);
  }

  private async write(): Promise<void> {
    if (!this.db) return;
    this.last = Date.now();
    try {
      await this.db.from("scans").update({ progress: this.steps }).eq("id", this.scanId);
    } catch {
      // ignore
    }
  }
}

/** Plain names for the scanner's check groups. */
export const CHECK_LABELS: Record<string, string> = {
  secrets: "Looking for keys and passwords in your code",
  "database-rules": "Checking your database security rules",
  "security-extra": "Checking sign-in, uploads and payment webhooks",
  "access-control": "Checking who can see and change what",
  "code-patterns": "Checking for injection and unsafe code",
  tracking: "Finding trackers and third-party services",
  "consent-flows": "Checking cookie consent and tracking choices",
  "privacy-extra": "Checking privacy features (delete account, data export)",
  "legal-text": "Reading your privacy policy and terms",
  "billing-flows": "Checking prices, subscriptions and cancellation",
  commerce: "Checking checkout and consumer rules",
  audience: "Checking age and audience rules",
  "ai-safety": "Checking your AI features",
  "accessibility-code": "Checking accessibility in your code",
  "app-structure": "Checking pages and app structure",
  "app-store": "Checking App Store and Google Play rules",
  "platform-rules": "Checking user content, children and licences",
  "sec-access": "Checking data access, keys and sign-in",
  "sec-abuse": "Checking for ways to run up your bills or abuse your app",
  "sec-platform": "Checking packages, build pipeline and hosting setup",
};
