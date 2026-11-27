import { isCodeFile, lineOf, stripNonCode } from "../files";
import type { Finding, RepoContext, SourceFile } from "../types";

// Shared helpers for checks. Code is read with comments and regex literals
// blanked out, so pattern lists and notes are not mistaken for real usage.

const cache = new WeakMap<RepoContext, SourceFile[]>();

/** Code files (not tests, fixtures or docs) with comments stripped. */
export function code(ctx: RepoContext): SourceFile[] {
  let list = cache.get(ctx);
  if (!list) {
    list = ctx.files
      .filter((f) => isCodeFile(f.path) && !isTestPath(f.path))
      .map((f) => ({ path: f.path, content: stripNonCode(f.content) }));
    cache.set(ctx, list);
  }
  return list;
}

export function isTestPath(p: string): boolean {
  return /(^|\/)(__tests__|tests?|spec|e2e|cypress|playwright|fixtures?|mocks?|stories|storybook)\//i.test(p) ||
    /\.(test|spec|stories)\.[cm]?[jt]sx?$/i.test(p);
}

/** First match of a pattern across code files, with its location. */
export function findIn(
  files: SourceFile[],
  pattern: RegExp,
): { file: SourceFile; index: number; match: string } | undefined {
  for (const file of files) {
    const re = new RegExp(pattern.source, pattern.flags.replace("g", ""));
    const m = re.exec(file.content);
    if (m) return { file, index: m.index, match: m[0] };
  }
  return undefined;
}

export function anyIn(files: SourceFile[], pattern: RegExp): boolean {
  return findIn(files, pattern) !== undefined;
}

export function allDeps(ctx: RepoContext): Set<string> {
  return new Set([
    ...Object.keys(ctx.packageJson?.dependencies ?? {}),
    ...Object.keys(ctx.packageJson?.devDependencies ?? {}),
  ]);
}

export function hasDep(ctx: RepoContext, ...names: (string | RegExp)[]): boolean {
  const deps = allDeps(ctx);
  return names.some((n) => (typeof n === "string" ? deps.has(n) : [...deps].some((d) => n.test(d))));
}

export type AppKind = { mobile: boolean; ios: boolean; android: boolean; extension: boolean };

/** Whether the repository builds a phone app or a browser extension. */
export function appKind(ctx: RepoContext): AppKind {
  const p = ctx.allPaths.filter((x) => !isTestPath(x));
  const expo = hasDep(ctx, "expo", "react-native");
  const capacitor = hasDep(ctx, "@capacitor/core");
  const ios = expo || capacitor || p.some((x) => /(^|\/)ios\/|Info\.plist$|\.xcodeproj\//.test(x));
  const android = expo || capacitor || p.some((x) => /AndroidManifest\.xml$|(^|\/)android\/app\//.test(x));
  const extension = ctx.files.some(
    (f) => /(^|\/)manifest\.json$/.test(f.path) && /"manifest_version"\s*:\s*[23]/.test(f.content),
  );
  return { mobile: ios || android, ios, android, extension };
}

/** Builds a finding with file and line from a match. */
export function at(
  base: Omit<Finding, "file" | "line" | "evidence">,
  hit?: { file: SourceFile; index: number; match: string },
  evidence?: string,
): Finding {
  if (!hit) return base;
  return {
    ...base,
    file: hit.file.path,
    line: lineOf(hit.file.content, hit.index),
    evidence: evidence ?? hit.match.replace(/\s+/g, " ").trim().slice(0, 120),
  };
}

/** Words that suggest the app is aimed at children. */
export const CHILD_SIGNALS =
  /\b(for kids|kids'? app|children'?s app|for children|ages? [3-9]\s*(-|to)\s*1[0-2]|preschool|toddlers?|primary school|elementary school|coppa)\b/i;

/** Words that suggest the app handles health information. */
export const HEALTH_SIGNALS =
  /\b(symptoms?|diagnos(is|es)|period tracker|menstrual|fertility|ovulation|pregnan(cy|t)|mental health|therapy|therapist|medication|prescription|blood pressure|glucose|diabetes|heart rate|calorie deficit|mood tracker)\b/i;
