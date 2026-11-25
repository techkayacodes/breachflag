import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { RepoContext, SourceFile } from "./types";

const SKIP_DIRS = new Set([
  ".git", "node_modules", ".next", "dist", "build", "out", "coverage",
  ".vercel", ".turbo", ".cache", "vendor", "Pods", ".expo",
]);

const TEXT_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".astro",
  ".html", ".htm", ".json", ".sql", ".rules", ".env", ".py", ".rb", ".php",
  ".go", ".java", ".kt", ".swift", ".dart", ".yml", ".yaml", ".toml", ".md",
  ".mdx", ".txt", ".plist", ".xml", ".gradle", ".properties", ".sh",
]);

const MAX_FILE_BYTES = 1_000_000;
const MAX_FILES = 20_000;

function isTextFile(name: string): boolean {
  if (name.startsWith(".env")) return true;
  if (name === "firestore.rules" || name === "storage.rules") return true;
  return TEXT_EXTENSIONS.has(path.extname(name).toLowerCase());
}

/** Reads every text file in a repository, skipping build output and dependencies. */
export async function loadRepository(root: string): Promise<RepoContext> {
  const files: SourceFile[] = [];

  async function walk(dir: string): Promise<void> {
    if (files.length >= MAX_FILES) return;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(full);
      } else if (entry.isFile() && isTextFile(entry.name)) {
        const info = await stat(full);
        if (info.size > MAX_FILE_BYTES) continue;
        if (entry.name === "package-lock.json" || entry.name.endsWith(".lock")) continue;
        const content = await readFile(full, "utf8");
        files.push({
          path: path.relative(root, full).split(path.sep).join("/"),
          content,
        });
      }
    }
  }

  await walk(root);

  let packageJson: RepoContext["packageJson"];
  const pkg = files.find((f) => f.path === "package.json");
  if (pkg) {
    try {
      packageJson = JSON.parse(pkg.content);
    } catch {
      packageJson = undefined;
    }
  }

  return { files, packageJson };
}

/** 1-based line number of a character offset. */
export function lineOf(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

/** Keeps the first few characters of a secret so the owner can recognise it. */
export function redact(secret: string): string {
  const keep = Math.min(8, Math.floor(secret.length / 3));
  return `${secret.slice(0, keep)}…[redacted]`;
}

const CODE_EXT = /\.(tsx?|jsx?|mjs|cjs|vue|svelte|astro|html?)$/i;
export function isCodeFile(p: string): boolean {
  return CODE_EXT.test(p);
}

/** True for files that end up in the browser in common front-end setups. */
export function isLikelyClientFile(f: SourceFile): boolean {
  if (!isCodeFile(f.path)) return false;
  if (/(^|\/)(supabase\/functions|api|server|backend|functions)\//.test(f.path)) return false;
  if (/(^|\/)route\.(t|j)s$/.test(f.path)) return false;
  if (/\.server\.(t|j)sx?$/.test(f.path)) return false;
  if (/^\s*["']use server["']/m.test(f.content)) return false;
  return true;
}

export function hasDependency(ctx: RepoContext, name: string | RegExp): boolean {
  const all = {
    ...(ctx.packageJson?.dependencies ?? {}),
    ...(ctx.packageJson?.devDependencies ?? {}),
  };
  return Object.keys(all).some((k) =>
    typeof name === "string" ? k === name : name.test(k),
  );
}

const REGEX_LITERAL =
  /(^|[=(,:[!&|?{};]|\breturn)(\s*)\/(?![*/])(?:[^/\\\n[]|\\.|\[(?:[^\]\\\n]|\\.)*\])+\/[dgimsuyv]*/gm;

/**
 * Code with comments and regular expression literals blanked out, keeping
 * line numbers the same. Stops pattern lists (like our own) being read as usage.
 */
export function stripNonCode(content: string): string {
  const blank = (s: string) => s.replace(/[^\n]/g, " ");
  return content
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, pre: string) => pre + blank(m.slice(pre.length)))
    .replace(REGEX_LITERAL, (m, pre: string, ws: string) => pre + ws + blank(m.slice(pre.length + ws.length)));
}
