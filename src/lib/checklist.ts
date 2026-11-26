import { CHECK_IDS } from "@/scanner";
import { LIVE_CHECK_IDS } from "@/live/ids";
import { BASELINE, type BaselineItem } from "./baseline-data";
import { QUESTION_CHECK_IDS, type Answers } from "./questions";

// Everything in the 323-check baseline that BreachFlag can't decide by itself
// becomes a "to confirm" item, shown only where it applies to the app.

const AUTOMATED = new Set([...CHECK_IDS, ...LIVE_CHECK_IDS, ...QUESTION_CHECK_IDS]);

const SECTOR_ITEMS: Record<string, string[]> = {
  health: ["SCT-01", "SCT-03", "SCT-05"],
  money: ["SCT-07", "SCT-09", "SCT-10", "SCT-11", "SCT-12", "SCT-13"],
  hiring: ["SCT-17", "AIX-17"],
};

export type Signals = { mobile?: boolean };

function list(a: Answers, id: string): string[] {
  const v = a[id];
  return Array.isArray(v) ? v : v ? [v] : [];
}

/** Items that only make sense for phone apps or installed software. */
const MOBILE_ONLY = new Set(["SEC-29", "SEC-30", "ACC-19", "CKS-21", "CKS-22", "KID-17", "KID-18", "KID-19"]);
/** Items about physical devices, which BreachFlag users don't ship. */
const HARDWARE_ONLY = new Set(["SEC-33"]);

export function applies(item: BaselineItem, a: Answers, signals: Signals): boolean {
  const prefix = item.id.slice(0, 3);
  if (HARDWARE_ONLY.has(item.id)) return false;
  if (MOBILE_ONLY.has(item.id) && !signals.mobile) return false;
  const where = list(a, "where");
  const knowsWhere = where.length > 0;
  if (knowsWhere) {
    if (/^US:/.test(item.check) && !where.includes("us")) return false;
    if (/^EU:/.test(item.check) && !where.includes("eu")) return false;
    if (/^UK:/.test(item.check) && !where.includes("uk")) return false;
  }
  switch (prefix) {
    case "PAY":
      return a.charge !== "no";
    case "MKT":
      return !list(a, "marketing").includes("none");
    case "KID":
      return a.kids !== "no";
    case "UGC":
      return a.ugc !== "no";
    case "AIX":
      return a.ai !== "no";
    case "APP":
      return Boolean(signals.mobile);
    case "SCT": {
      const sectors = list(a, "sector");
      return sectors.some((s) => SECTOR_ITEMS[s]?.includes(item.id));
    }
    default:
      return true;
  }
}

/** Baseline items still to confirm for an app. */
export function toConfirm(a: Answers, signals: Signals): BaselineItem[] {
  return BASELINE.filter((item) => !AUTOMATED.has(item.id) && applies(item, a, signals));
}

export const BASELINE_TOTAL = BASELINE.length;
export const AUTOMATED_TOTAL = BASELINE.filter((i) => AUTOMATED.has(i.id)).length;
