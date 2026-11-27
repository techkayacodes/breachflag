import { BASELINE, type BaselineItem } from "./baseline-data";
import { SECURITY } from "./security-data";

// What BreachFlag checks, in two separate areas:
//   Compliance: the law, store rules and consumer rules (292 checks).
//   Security:   being hacked, run up on cost or abused (150 checks).
// The scanners were written against the original 323-item baseline, which
// held 33 security items (SEC-01 to SEC-33). 31 of those now live in the
// Security catalogue under new IDs; SEC-29 (EU Cyber Resilience Act) and
// SEC-33 (UK device security law) are laws, so they stay in Compliance.

export type Pillar = "compliance" | "security";
export type CatalogItem = BaselineItem & { pillar: Pillar };

/** Scanner IDs that now belong to the Security catalogue. */
export const SEC_TO_SECURITY: Record<string, string> = {
  "SEC-01": "DAT-01",
  "SEC-02": "KEY-01",
  "SEC-03": "DAT-08",
  "SEC-04": "DAT-09",
  "SEC-05": "DAT-10",
  "SEC-06": "AUT-01",
  "SEC-07": "AUT-02",
  "SEC-08": "AUT-03",
  "SEC-09": "HST-01",
  "SEC-10": "HST-02",
  "SEC-11": "HST-04",
  "SEC-12": "HST-03",
  "SEC-13": "DAT-06",
  "SEC-14": "DAT-18",
  "SEC-15": "HST-05",
  "SEC-16": "SUP-01",
  "SEC-17": "SUP-06",
  "SEC-18": "PMT-01",
  "SEC-19": "AUT-04",
  "SEC-20": "AUT-05",
  "SEC-21": "AIS-01",
  "SEC-22": "AIS-02",
  "SEC-23": "CST-02",
  "SEC-24": "DAT-21",
  "SEC-25": "MON-01",
  "SEC-26": "MON-02",
  "SEC-27": "MON-03",
  "SEC-28": "MON-04",
  "SEC-30": "KEY-13",
  "SEC-31": "HST-06",
  "SEC-32": "HST-17",
};

/** Compliance checks that are also security checks: a finding counts in both lists. */
export const ALSO_SECURITY: Record<string, string> = {
  "PAY-24": "PMT-02",
  "SCT-10": "PMT-10",
};

export const COMPLIANCE: CatalogItem[] = BASELINE.filter((b) => !SEC_TO_SECURITY[b.id]).map((b) => ({ ...b, pillar: "compliance" as const }));
export const SECURITY_CHECKS: CatalogItem[] = SECURITY.map((b) => ({ ...b, pillar: "security" as const }));
export const CATALOG: CatalogItem[] = [...COMPLIANCE, ...SECURITY_CHECKS];
const BY_ID = new Map(CATALOG.map((c) => [c.id, c]));

export const PILLARS: { id: Pillar; name: string; blurb: string; count: number }[] = [
  { id: "compliance", name: "Compliance", blurb: "Privacy law, cookies, consumer law, accessibility, AI rules and app store policies.", count: COMPLIANCE.length },
  { id: "security", name: "Security", blurb: "Leaked keys, open databases, other people's data, and anyone running up your bills.", count: SECURITY_CHECKS.length },
];

export function catalogItem(id: string): CatalogItem | undefined {
  return BY_ID.get(id);
}

export function pillarOf(id: string): Pillar {
  return BY_ID.get(id)?.pillar ?? (/^(DAT|KEY|AUT|CST|AIS|PMT|ABU|SUP|HST|MON)-/.test(id) ? "security" : "compliance");
}

/** The catalogue ID for a scanner ID. */
export function toCatalogId(id: string): string {
  return SEC_TO_SECURITY[id] ?? id;
}

/** Translates scanner IDs (and adds the security twin for shared checks). */
export function toCatalogIds(ids: Iterable<string>): string[] {
  const out = new Set<string>();
  for (const id of ids) {
    out.add(toCatalogId(id));
    if (ALSO_SECURITY[id]) out.add(ALSO_SECURITY[id]);
  }
  return [...out];
}

/** Rewrites findings to catalogue IDs, duplicating shared checks into Security. */
export function toCatalogFindings<T extends { checkId: string }>(findings: T[]): T[] {
  const out: T[] = [];
  for (const f of findings) {
    out.push({ ...f, checkId: toCatalogId(f.checkId) });
    if (ALSO_SECURITY[f.checkId]) out.push({ ...f, checkId: ALSO_SECURITY[f.checkId] });
  }
  return out;
}
