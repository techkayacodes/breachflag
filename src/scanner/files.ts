import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { LockPackage, RepoContext, ScanOptions, SourceFile } from "./types";

const SKIP_DIRS = new Set([
  ".git", "node_modules", ".next", "dist", "build", "out", "coverage",
  ".vercel", ".turbo", ".cache", "vendor", "Pods", ".expo",
  // Tests and their sample data are full of deliberately fake keys and bad
  // code. Flagging them would bury the real issues.
  "test", "tests", "__tests__", "__mocks__", "fixtures", "e2e", "cypress",
]);
const TEST_FILE = /\.(test|spec|stories)\.[cm]?[jt]sx?$/i;

const TEXT_EXTENSIONS = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".vue", ".svelte", ".astro",
  ".html", ".htm", ".json", ".sql", ".rules", ".env", ".py", ".rb", ".php",
  ".go", ".java", ".kt", ".swift", ".dart", ".yml", ".yaml", ".toml", ".md",
  ".mdx", ".txt", ".plist", ".xml", ".gradle", ".properties", ".sh", ".xcprivacy",
]);

const MAX_FILE_BYTES = 1_000_000;
const MAX_FILES = 20_000;

function isTextFile(name: string): boolean {
  if (name.startsWith(".env")) return true;
  if (name === "firestore.rules" || name === "storage.rules") return true;
  return TEXT_EXTENSIONS.has(path.extname(name).toLowerCase());
}

/**
 * Patterns from a .breachflagignore file in the repository root, one per line,
 * like a simple .gitignore: "docs/", "src/rules/**", "*.snap", "data.json".
 * Lines starting with # are comments. Matching files aren't scanned.
 */
export function parseIgnore(text: string): RegExp[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#") && !l.startsWith("!"))
    .map((l) => {
      const dir = l.endsWith("/");
      let p = dir ? l.slice(0, -1) : l;
      // Like .gitignore: a pattern with a slash in it is relative to the root.
      const anchored = p.includes("/");
      p = p.replace(/^\//, "");
      const body = p
        .split("**")
        .map((part) => part.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]"))
        .join(".*");
      return new RegExp(`${anchored ? "^" : "(^|/)"}${body}${dir ? "/" : "(/|$)"}`);
    });
}

async function readIgnore(root: string): Promise<RegExp[]> {
  try {
    return parseIgnore(await readFile(path.join(root, ".breachflagignore"), "utf8"));
  } catch {
    return [];
  }
}

/** Reads every text file in a repository, skipping build output and dependencies. */
export async function loadRepository(root: string, options: ScanOptions = {}): Promise<RepoContext> {
  const ignore = await readIgnore(root);
  const ignored = (rel: string) => ignore.some((re) => re.test(rel));
  const files: SourceFile[] = [];
  const allPaths: string[] = [];
  const binary: { path: string; bytes: Buffer }[] = [];
  let lockRaw: string | undefined;

  async function walk(dir: string): Promise<void> {
    if (files.length >= MAX_FILES) return;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full).split(path.sep).join("/");
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name) && !ignored(`${rel}/`)) await walk(full);
      } else if (entry.isFile() && !TEST_FILE.test(entry.name) && !ignored(rel)) {
        if (allPaths.length < MAX_FILES * 2) allPaths.push(rel);
        if (rel === "package-lock.json") {
          const info = await stat(full);
          if (info.size < 40_000_000) lockRaw = await readFile(full, "utf8");
          continue;
        }
        if (/\.pdf$/i.test(entry.name) && binary.length < 20) {
          const info = await stat(full);
          if (info.size < 5_000_000) binary.push({ path: rel, bytes: await readFile(full) });
          continue;
        }
        if (!isTextFile(entry.name)) continue;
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

  return { files, allPaths, binary, lockPackages: parseLockfile(lockRaw), packageJson, options };
}

/** Reads package names, versions and licences from an npm lockfile (v2 or v3). */
export function parseLockfile(raw: string | undefined): LockPackage[] {
  if (!raw) return [];
  try {
    const lock = JSON.parse(raw) as {
      packages?: Record<string, { version?: string; license?: string; dev?: boolean; name?: string }>;
    };
    const out: LockPackage[] = [];
    for (const [key, p] of Object.entries(lock.packages ?? {})) {
      if (!key || !p.version) continue;
      const name = p.name ?? key.split("node_modules/").pop() ?? key;
      out.push({ name, version: p.version, license: p.license, dev: Boolean(p.dev) });
    }
    return out;
  } catch {
    return [];
  }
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
