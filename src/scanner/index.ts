import { detectBuilders } from "./builders";
import { loadRepository } from "./files";
import { appStructureCheck } from "./checks/app-structure";
import { codePatternsCheck } from "./checks/code-patterns";
import { databaseRulesCheck } from "./checks/database-rules";
import { detectVendors } from "./checks/detect";
import { appKind } from "./checks/helpers";
import { secretsCheck } from "./checks/secrets";
import { trackingCheck } from "./checks/tracking";
import { securityExtraCheck } from "./checks/security-extra";
import { privacyExtraCheck } from "./checks/privacy-extra";
import { commerceCheck } from "./checks/commerce";
import { audienceCheck } from "./checks/audience";
import { appStoreCheck } from "./checks/app-store";
import { legalTextCheck } from "./checks/legal-text";
import { accessControlCheck } from "./checks/access-control";
import { consentFlowsCheck } from "./checks/consent-flows";
import { billingFlowsCheck } from "./checks/billing-flows";
import { aiSafetyCheck } from "./checks/ai-safety";
import { accessibilityCodeCheck } from "./checks/accessibility-code";
import { platformRulesCheck } from "./checks/platform-rules";
import { secAccessCheck } from "./checks/sec-access";
import { secAbuseCheck } from "./checks/sec-abuse";
import { secPlatformCheck } from "./checks/sec-platform";
import type { Check, Finding, RepoContext, ScanOptions } from "./types";
import { detectProfile, type AppProfile } from "@/coverage/profile";
import { identifiersFrom, type Identifiers } from "@/lookups";
import { buildPack } from "@/ai/review";
import { buildCorpus, type EvidenceCorpus } from "@/evidence";
import { toCatalogFindings, toCatalogIds } from "@/lib/catalog";

export type { Finding, ScanOptions, Severity } from "./types";

export const CHECKS: Check[] = [
  secretsCheck,
  databaseRulesCheck,
  trackingCheck,
  codePatternsCheck,
  appStructureCheck,
  securityExtraCheck,
  privacyExtraCheck,
  commerceCheck,
  audienceCheck,
  appStoreCheck,
  legalTextCheck,
  accessControlCheck,
  consentFlowsCheck,
  billingFlowsCheck,
  aiSafetyCheck,
  accessibilityCodeCheck,
  platformRulesCheck,
  secAccessCheck,
  secAbuseCheck,
  secPlatformCheck,
];

/** Every baseline check ID the code scanner can currently report. */
export const CHECK_IDS: string[] = [...new Set(CHECKS.flatMap((c) => c.ids))].sort();

export type ScanResult = {
  checksRun: number;
  /** True when the repository builds a phone app. */
  mobile: boolean;
  /** What the app does, used to decide which checks apply. */
  profile: AppProfile;
  /** Check IDs that actually ran on this repository. */
  ran: string[];
  /** App IDs, domains and registration numbers for public lookups. */
  identifiers: Identifiers;
  /** Text bundle for the AI review (redacted, capped). */
  aiPack: string;
  /** Docs, policies and code to search for evidence. */
  corpus: EvidenceCorpus;
  /** Package names from package.json, for registry lookups. */
  packages: string[];
  findings: Finding[];
  vendors: string[];
  /** AI building tools the app was made with (Lovable, Cursor and so on), for anonymous statistics. */
  builders: string[];
  filesScanned: number;
  counts: { high: number; med: number; low: number };
};

const ORDER = { high: 0, med: 1, low: 2 } as const;

export async function scanContext(ctx: RepoContext): Promise<ScanResult> {
  const results = await Promise.all(
    CHECKS.map(async (c) => {
      let out: Finding[] = [];
      try {
        out = await c.run(ctx);
      } catch {
        // One broken check must never sink the whole scan.
        out = [];
      }
      try {
        ctx.options.onCheck?.(c.name, out.length);
      } catch {
        // progress reporting must never break a scan
      }
      return out;
    }),
  );
  const findings = results.flat().sort(
    (a, b) =>
      ORDER[a.severity] - ORDER[b.severity] ||
      a.checkId.localeCompare(b.checkId) ||
      (a.file ?? "").localeCompare(b.file ?? ""),
  );
  const counts = { high: 0, med: 0, low: 0 };
  for (const f of findings) counts[f.severity]++;
  const ran = new Set<string>();
  for (const c of CHECKS) {
    let ids = c.ids;
    try {
      if (c.coverage) ids = c.coverage(ctx);
    } catch {
      ids = [];
    }
    for (const id of ids) ran.add(id);
  }
  for (const f of findings) ran.add(f.checkId);
  const profile = detectProfile(ctx);
  const vendors = detectVendors(ctx).vendors.map((v) => v.name);
  return {
    ran: toCatalogIds(ran).sort(),
    identifiers: identifiersFrom(ctx),
    checksRun: CHECK_IDS.length,
    mobile: appKind(ctx).mobile,
    profile,
    aiPack: buildPack(ctx, profile, vendors),
    corpus: buildCorpus(ctx),
    packages: Object.keys({ ...(ctx.packageJson?.dependencies ?? {}), ...(ctx.packageJson?.devDependencies ?? {}) }),
    findings: toCatalogFindings(findings),
    vendors,
    builders: detectBuilders(ctx),
    filesScanned: ctx.files.length,
    counts,
  };
}

/** Scans a checked-out repository on disk. */
export async function scanRepository(dir: string, options: ScanOptions = {}): Promise<ScanResult> {
  const ctx = await loadRepository(dir, options);
  try {
    options.onLoaded?.(ctx.files.length);
  } catch {
    // ignore
  }
  return scanContext(ctx);
}
