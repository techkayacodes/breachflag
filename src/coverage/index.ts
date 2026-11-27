import { CATALOG, type Pillar, pillarOf, toCatalogId } from "@/lib/catalog";
import { notApplicableReason } from "./applies";
import type { AppProfile } from "./profile";

export { detectProfile, mergeProfiles, type AppProfile } from "./profile";
export { notApplicableReason } from "./applies";

// Every check (292 compliance, 150 security) ends a scan with exactly one result:
//   issue        an engine found a problem
//   no_evidence  an evidence check looked and found nothing showing it's handled
//   clear        an engine ran the check and found nothing
//   na           the check doesn't apply to this app (with a reason)
//   needs_site   only a live-site check can run it, and no live site is added
//   pending      no engine covers it yet

export type Result = "issue" | "no_evidence" | "clear" | "na" | "needs_site" | "pending";

/** Compact codes stored in the scan summary. */
export const CODE: Record<Result, string> = { issue: "i", no_evidence: "e", clear: "c", na: "n", needs_site: "s", pending: "p" };
export const FROM_CODE: Record<string, Result> = Object.fromEntries(Object.entries(CODE).map(([k, v]) => [v, k as Result]));

export const RESULT_LABEL: Record<Result, string> = {
  issue: "Issue found",
  no_evidence: "No evidence found",
  clear: "No issue found",
  na: "Doesn't apply",
  needs_site: "Needs your live site",
  pending: "Not checked yet",
};

export type ResultInput = {
  profile: AppProfile;
  /** Check IDs each engine ran this scan. */
  ran: Set<string>;
  /** Check IDs only a live-site visit can run. */
  liveOnly: Set<string>;
  liveRan: boolean;
  findings: { checkId: string; source?: string }[];
};

export function resolveResults({ profile, ran, liveOnly, liveRan, findings }: ResultInput): Record<string, Result> {
  const issue = new Set(findings.filter((f) => f.source !== "evidence").map((f) => f.checkId));
  const noEvidence = new Set(findings.filter((f) => f.source === "evidence").map((f) => f.checkId));
  const out: Record<string, Result> = {};
  for (const { id } of CATALOG) {
    // A real issue always shows, even if detection thought the check didn't apply.
    if (issue.has(id)) out[id] = "issue";
    else if (notApplicableReason(id, profile)) out[id] = "na";
    else if (noEvidence.has(id)) out[id] = "no_evidence";
    else if (ran.has(id)) out[id] = "clear";
    else if (!liveRan && liveOnly.has(id)) out[id] = "needs_site";
    else out[id] = "pending";
  }
  return out;
}

export function encodeResults(r: Record<string, Result>): Record<string, string> {
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, CODE[v]]));
}

export function decodeResults(r: Record<string, string> | undefined | null): Record<string, Result> {
  // Older scans stored security results under SEC-xx IDs.
  return Object.fromEntries(Object.entries(r ?? {}).map(([k, v]) => [toCatalogId(k), FROM_CODE[v] ?? "pending"]));
}

export function tally(r: Record<string, Result>): Record<Result, number> {
  const t: Record<Result, number> = { issue: 0, no_evidence: 0, clear: 0, na: 0, needs_site: 0, pending: 0 };
  for (const v of Object.values(r)) t[v]++;
  return t;
}

/** Totals for one area of the product (compliance or security). */
export function tallyPillar(r: Record<string, Result>, pillar: Pillar): Record<Result, number> {
  const t: Record<Result, number> = { issue: 0, no_evidence: 0, clear: 0, na: 0, needs_site: 0, pending: 0 };
  for (const [id, v] of Object.entries(r)) if (pillarOf(id) === pillar) t[v]++;
  return t;
}
