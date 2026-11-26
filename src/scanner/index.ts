import { loadRepository } from "./files";
import { appStructureCheck } from "./checks/app-structure";
import { codePatternsCheck } from "./checks/code-patterns";
import { databaseRulesCheck } from "./checks/database-rules";
import { detectVendors } from "./checks/detect";
import { secretsCheck } from "./checks/secrets";
import { trackingCheck } from "./checks/tracking";
import type { Check, Finding, RepoContext } from "./types";

export type { Finding, Severity } from "./types";

export const CHECKS: Check[] = [
  secretsCheck,
  databaseRulesCheck,
  trackingCheck,
  codePatternsCheck,
  appStructureCheck,
];

/** Every baseline check ID the code scanner can currently report. */
export const CHECK_IDS: string[] = [...new Set(CHECKS.flatMap((c) => c.ids))].sort();

export type ScanResult = {
  checksRun: number;
  findings: Finding[];
  vendors: string[];
  filesScanned: number;
  counts: { high: number; med: number; low: number };
};

const ORDER = { high: 0, med: 1, low: 2 } as const;

export function scanContext(ctx: RepoContext): ScanResult {
  const findings = CHECKS.flatMap((c) => c.run(ctx)).sort(
    (a, b) =>
      ORDER[a.severity] - ORDER[b.severity] ||
      a.checkId.localeCompare(b.checkId) ||
      (a.file ?? "").localeCompare(b.file ?? ""),
  );
  const counts = { high: 0, med: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;
  return {
    checksRun: CHECK_IDS.length,
    findings,
    vendors: detectVendors(ctx).vendors.map((v) => v.name),
    filesScanned: ctx.files.length,
    counts,
  };
}

/** Scans a checked-out repository on disk. */
export async function scanRepository(dir: string): Promise<ScanResult> {
  return scanContext(await loadRepository(dir));
}
