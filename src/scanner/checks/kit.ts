import { BASELINE } from "@/lib/baseline-data";
import { SECURITY } from "@/lib/security-data";
import { lineOf } from "../files";
import type { Finding, RepoContext, SourceFile } from "../types";
import { code, isTestPath } from "./helpers";

// Small helpers shared by the deeper checks.

const SEVERITY = new Map([...BASELINE, ...SECURITY].map((b) => [b.id, b.severity]));

/** A finding for a baseline check, with the baseline's severity unless given. */
export function issue(
  checkId: string,
  title: string,
  detail: string,
  fix: string,
  where?: { file: SourceFile; index: number; match?: string } | { path: string; line?: number; evidence?: string },
  severity?: Finding["severity"],
): Finding {
  const f: Finding = { checkId, severity: severity ?? SEVERITY.get(checkId) ?? "med", title, detail, fix };
  if (where && "file" in where) {
    f.file = where.file.path;
    f.line = lineOf(where.file.content, where.index);
    if (where.match) f.evidence = where.match.replace(/\s+/g, " ").trim().slice(0, 120);
  } else if (where) {
    f.file = where.path;
    if (where.line) f.line = where.line;
    if (where.evidence) f.evidence = where.evidence.slice(0, 120);
  }
  return f;
}

/** Every match of a pattern across files (first per file). */
export function hits(files: SourceFile[], pattern: RegExp): { file: SourceFile; index: number; match: string }[] {
  const out: { file: SourceFile; index: number; match: string }[] = [];
  for (const file of files) {
    const re = new RegExp(pattern.source, pattern.flags.replace("g", ""));
    const m = re.exec(file.content);
    if (m) out.push({ file, index: m.index, match: m[0] });
  }
  return out;
}

export function first(files: SourceFile[], pattern: RegExp) {
  return hits(files, pattern)[0];
}

/** Turns markup into plain words for reading legal text. */
export function plainText(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z]+;|&#\d+;/gi, " ")
    .replace(/[{}`]/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export type LegalDoc = { file: SourceFile; text: string };

const LEGAL_PATH: Record<"privacy" | "terms" | "cookies" | "accessibility" | "imprint", RegExp> = {
  privacy: /privacy|datenschutz|gdpr/i,
  terms: /terms|tos\b|conditions|eula|agb|user-?agreement/i,
  cookies: /cookie/i,
  accessibility: /accessibility/i,
  imprint: /impressum|imprint|legal-?notice/i,
};

const cache = new WeakMap<RepoContext, Map<string, LegalDoc[]>>();

/** Legal pages found in the repository, by kind, as plain lower-case text. */
export function legal(ctx: RepoContext, kind: keyof typeof LEGAL_PATH): LegalDoc[] {
  let byKind = cache.get(ctx);
  if (!byKind) {
    byKind = new Map();
    cache.set(ctx, byKind);
  }
  const hit = byKind.get(kind);
  if (hit) return hit;
  const docs = ctx.files
    .filter((f) => LEGAL_PATH[kind].test(f.path) && /\.(tsx?|jsx?|vue|svelte|astro|html?|mdx?|txt)$/i.test(f.path) && !isTestPath(f.path))
    .map((file) => ({ file, text: plainText(file.content) }))
    .filter((d) => d.text.length > 400);
  byKind.set(kind, docs);
  return docs;
}

export function legalText(ctx: RepoContext, kind: keyof typeof LEGAL_PATH): string {
  return legal(ctx, kind).map((d) => d.text).join(" ");
}

/** Plain text of every page-like file (for footers, marketing copy and the like). */
export function siteText(ctx: RepoContext): string {
  return code(ctx)
    .filter((f) => /\.(tsx|jsx|vue|svelte|astro|html?)$/i.test(f.path))
    .map((f) => plainText(f.content))
    .join(" ");
}

/** UI files: components and pages. */
export function uiFiles(ctx: RepoContext): SourceFile[] {
  return code(ctx).filter((f) => /\.(tsx|jsx|vue|svelte|astro|html?)$/i.test(f.path));
}

/** Server-side files: API routes, server actions, edge functions, backends. */
export function serverFiles(ctx: RepoContext): SourceFile[] {
  return code(ctx).filter(
    (f) =>
      /(^|\/)(api|server|functions|supabase\/functions|routes|backend|lib\/server|actions?)\//i.test(f.path) ||
      /(route|actions?|server|\+server|\+page\.server)\.[cm]?[jt]sx?$/i.test(f.path) ||
      /^\s*["']use server["']/m.test(f.content),
  );
}

export function clientFiles(ctx: RepoContext): SourceFile[] {
  const server = new Set(serverFiles(ctx).map((f) => f.path));
  return code(ctx).filter((f) => !server.has(f.path) && /\.(tsx|jsx|vue|svelte|astro|[cm]?[jt]s)$/i.test(f.path));
}
