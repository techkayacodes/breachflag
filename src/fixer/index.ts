import type { RepoContext } from "@/scanner/types";

// Automatic fixes. Each fixer only makes changes that are safe to apply
// without knowing the app's intent; anything that needs judgement stays on
// the to-do list. Every change goes into a pull request the owner reviews.

export type FileChange = { path: string; content: string | null }; // null = delete

export type FixResult = {
  /** Baseline check IDs this fix addresses. */
  ids: string[];
  /** One plain sentence for the pull request description. */
  summary: string;
  changes: FileChange[];
};

export type FixOptions = {
  /** Email for security.txt. */
  contactEmail?: string;
  /** Verification token for the user's live site, if added but not yet verified. */
  verifyToken?: string;
  now?: Date;
};

type Fixer = (ctx: RepoContext, files: Map<string, string>, opts: FixOptions) => FixResult | null;

const MARKUP = /\.(html?|[jt]sx|vue|svelte|astro)$/i;

function publicDir(ctx: RepoContext): string | null {
  if (ctx.allPaths.some((p) => p.startsWith("public/"))) return "public";
  if (ctx.packageJson && ("vite" in { ...ctx.packageJson.dependencies, ...ctx.packageJson.devDependencies } || "next" in { ...ctx.packageJson.dependencies, ...ctx.packageJson.devDependencies })) return "public";
  return null;
}

/** ACC-10: page language. */
const pageLanguage: Fixer = (_ctx, files) => {
  const changes: FileChange[] = [];
  for (const [path, content] of files) {
    if (!/(^|\/)(index\.html|layout\.[jt]sx|_document\.[jt]sx|app\.html)$/.test(path)) continue;
    const next = content.replace(/<html(?![^>]*\blang=)([^>]*)>/i, '<html lang="en"$1>');
    if (next !== content) changes.push({ path, content: next });
  }
  return changes.length ? { ids: ["ACC-10"], summary: "Set the page language to English so screen readers pronounce it correctly.", changes } : null;
};

/** ACC-11: allow pinch-zoom on phones. */
const allowZoom: Fixer = (_ctx, files) => {
  const changes: FileChange[] = [];
  for (const [path, content] of files) {
    if (!MARKUP.test(path) && !/layout\.[jt]sx?$/.test(path)) continue;
    const next = content.replace(/(name=["']viewport["'][^>]*content=["'])([^"']*)(["'])/gi, (_m, a: string, value: string, b: string) => {
      const cleaned = value
        .split(",")
        .map((s) => s.trim())
        .filter((s) => !/^user-scalable\s*=\s*(no|0)$/i.test(s) && !/^maximum-scale\s*=\s*1(\.0)?$/i.test(s))
        .join(", ");
      return `${a}${cleaned}${b}`;
    });
    if (next !== content) changes.push({ path, content: next });
  }
  return changes.length ? { ids: ["ACC-11"], summary: "Removed the viewport setting that stopped people zooming in on phones.", changes } : null;
};

/** MKT-03 and PRV-05: un-tick consent and marketing boxes. Only static ticks, never controlled state. */
const untickConsent: Fixer = (_ctx, files) => {
  const changes: FileChange[] = [];
  const box = /<input\b[^>]*type=["']checkbox["'][^>]*>/gi;
  for (const [path, content] of files) {
    if (!MARKUP.test(path)) continue;
    let touched = false;
    const next = content.replace(box, (tag, offset: number) => {
      // Only this checkbox's own label: its attributes, and the text up to the
      // end of its <label> (or the next tag), never its neighbours.
      const after = content.slice(offset + tag.length, offset + tag.length + 200);
      const labelEnd = after.search(/<\/label>|<input\b|<br\b|<\/(p|div|li)>/i);
      const own = tag + (labelEnd >= 0 ? after.slice(0, labelEnd) : after.slice(0, 80));
      if (!/(marketing|newsletter|offers|promotion|consent|agree|share|partners|third.part)/i.test(own)) return tag;
      const cleaned = tag
        .replace(/\s+defaultChecked(\s*=\s*\{\s*true\s*\})?(?=[\s/>])/g, "")
        .replace(/\s+checked(\s*=\s*(\{\s*true\s*\}|["']checked["']|["']true["']))?(?=[\s/>])/g, "");
      if (cleaned !== tag) touched = true;
      return cleaned;
    });
    if (touched) changes.push({ path, content: next });
  }
  return changes.length
    ? { ids: ["MKT-03", "PRV-05"], summary: "Un-ticked consent and marketing checkboxes so people opt in themselves.", changes }
    : null;
};

/** CKS-20: privacy-enhanced YouTube embeds. */
const youtubeNoCookie: Fixer = (_ctx, files) => {
  const changes: FileChange[] = [];
  for (const [path, content] of files) {
    if (!MARKUP.test(path) && !/\.[jt]s$/.test(path)) continue;
    const next = content.replace(/https:\/\/(www\.)?youtube\.com\/embed\//g, "https://www.youtube-nocookie.com/embed/");
    if (next !== content) changes.push({ path, content: next });
  }
  return changes.length
    ? { ids: ["CKS-20"], summary: "Switched YouTube embeds to youtube-nocookie.com, which doesn't set tracking cookies until the video plays.", changes }
    : null;
};

/** SEC-02: remove committed environment files and ignore them. */
const removeEnvFiles: Fixer = (_ctx, files) => {
  const envs = [...files.keys()].filter(
    (p) => /(^|\/)\.env(\.[\w-]+)?$/.test(p) && !/\.(example|sample|template|dist)$/.test(p) && /^\s*[A-Z0-9_]+\s*=\s*\S+/m.test(files.get(p) ?? ""),
  );
  if (envs.length === 0) return null;
  const gitignore = files.get(".gitignore") ?? "";
  const lines = gitignore.split("\n").map((l) => l.trim());
  const add = [".env", ".env*.local", ".env.*", "!.env.example"].filter((l) => !lines.includes(l));
  const changes: FileChange[] = envs.map((path) => ({ path, content: null }));
  if (add.length) {
    changes.push({ path: ".gitignore", content: `${gitignore.replace(/\n*$/, "\n")}\n# Secrets: never commit these\n${add.join("\n")}\n` });
  }
  return {
    ids: ["SEC-02"],
    summary: `Removed ${envs.join(", ")} from the repository and added it to .gitignore. The keys are still in the history, so revoke and replace them.`,
    changes,
  };
};

/** SEC-28: security.txt. */
const securityTxt: Fixer = (ctx, _files, opts) => {
  const dir = publicDir(ctx);
  if (!dir || !opts.contactEmail) return null;
  if (ctx.allPaths.some((p) => /(^|\/)\.well-known\/security\.txt$/.test(p))) return null;
  const expires = new Date((opts.now ?? new Date()).getTime() + 365 * 24 * 3600 * 1000).toISOString();
  return {
    ids: ["SEC-28"],
    summary: "Added a security.txt so people who find a security problem know how to tell you.",
    changes: [{ path: `${dir}/.well-known/security.txt`, content: `Contact: mailto:${opts.contactEmail}\nExpires: ${expires}\nPreferred-Languages: en\n` }],
  };
};

/** SEC-15: production source maps off. */
const sourceMapsOff: Fixer = (_ctx, files) => {
  const changes: FileChange[] = [];
  for (const [path, content] of files) {
    if (/(^|\/)vite\.config\.[cm]?[jt]s$/.test(path)) {
      const next = content.replace(/sourcemap\s*:\s*true/g, "sourcemap: false");
      if (next !== content) changes.push({ path, content: next });
    }
    if (/(^|\/)next\.config\.[cm]?[jt]s$/.test(path)) {
      const next = content.replace(/productionBrowserSourceMaps\s*:\s*true/g, "productionBrowserSourceMaps: false");
      if (next !== content) changes.push({ path, content: next });
    }
  }
  return changes.length ? { ids: ["SEC-15"], summary: "Turned off public source maps in production builds.", changes } : null;
};

const HEADERS = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

/** SEC-10 and SEC-09: security headers where the host reads a config file from the repo. */
const securityHeaders: Fixer = (ctx, files) => {
  const vercel = files.get("vercel.json");
  if (vercel !== undefined) {
    try {
      const json = JSON.parse(vercel) as { headers?: unknown };
      if (json.headers) return null;
      json.headers = [{ source: "/(.*)", headers: HEADERS }];
      return {
        ids: ["SEC-10", "SEC-09"],
        summary: "Added security headers in vercel.json (framing protection, no MIME sniffing, referrer policy, HSTS).",
        changes: [{ path: "vercel.json", content: `${JSON.stringify(json, null, 2)}\n` }],
      };
    } catch {
      return null;
    }
  }
  const netlify = files.has("netlify.toml") || ctx.allPaths.includes("public/_redirects");
  if (netlify && !ctx.allPaths.includes("public/_headers")) {
    return {
      ids: ["SEC-10", "SEC-09"],
      summary: "Added security headers for Netlify (public/_headers).",
      changes: [{ path: "public/_headers", content: `/*\n${HEADERS.map((h) => `  ${h.key}: ${h.value}`).join("\n")}\n` }],
    };
  }
  return null;
};

/** SEC-01: row level security for Supabase tables that have an owner column. */
const rowLevelSecurity: Fixer = (_ctx, files, opts) => {
  const sql = [...files.entries()].filter(([p]) => /(^|\/)supabase\/migrations\/.*\.sql$/.test(p));
  if (sql.length === 0) return null;
  const all = sql.map(([, c]) => c).join("\n");
  const enabled = new Set([...all.matchAll(/alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?(?:"?public"?\.)?"?(\w+)"?\s+enable\s+row\s+level\s+security/gi)].map((m) => m[1].toLowerCase()));
  const statements: string[] = [];
  const done: string[] = [];
  for (const m of all.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?public"?\.)?"?(\w+)"?\s*\(([\s\S]*?)\);/gi)) {
    const table = m[1].toLowerCase();
    if (enabled.has(table) || done.includes(table)) continue;
    const body = m[2];
    let owner: string | null = null;
    if (/\buser_id\s+uuid/i.test(body)) owner = "user_id";
    else if (/\bowner_id\s+uuid/i.test(body)) owner = "owner_id";
    else if (/\bid\s+uuid[^,]*references\s+auth\.users/i.test(body)) owner = "id";
    if (!owner) continue;
    done.push(table);
    statements.push(
      `-- ${table}: each user can only see and change their own rows.`,
      `alter table public.${table} enable row level security;`,
      `create policy "Own rows: select" on public.${table} for select to authenticated using ((select auth.uid()) = ${owner});`,
      `create policy "Own rows: insert" on public.${table} for insert to authenticated with check ((select auth.uid()) = ${owner});`,
      `create policy "Own rows: update" on public.${table} for update to authenticated using ((select auth.uid()) = ${owner}) with check ((select auth.uid()) = ${owner});`,
      `create policy "Own rows: delete" on public.${table} for delete to authenticated using ((select auth.uid()) = ${owner});`,
      "",
    );
  }
  if (done.length === 0) return null;
  const stamp = opts.now ?? new Date();
  const name = `${stamp.toISOString().replace(/\D/g, "").slice(0, 14)}_breachflag_row_level_security.sql`;
  return {
    ids: ["SEC-01"],
    summary: `Added a migration turning on row level security for ${done.join(", ")}, so each user can only reach their own rows. Run it in Supabase after checking nothing in your app needs to read other users' rows.`,
    changes: [
      {
        path: `supabase/migrations/${name}`,
        content: `-- Added by BreachFlag. Review before running.\n-- Tables that should be public (for example a product list) need a\n-- different select policy instead.\n\n${statements.join("\n")}`,
      },
    ],
  };
};

/** Live site verification file, if the user started verification but hasn't added it. */
const verifyFile: Fixer = (ctx, _files, opts) => {
  const dir = publicDir(ctx);
  if (!dir || !opts.verifyToken) return null;
  return {
    ids: [],
    summary: "Added breachflag-verify.txt so BreachFlag can confirm the live site is yours and check it on every scan.",
    changes: [{ path: `${dir}/breachflag-verify.txt`, content: `${opts.verifyToken}\n` }],
  };
};

const FIXERS: Fixer[] = [
  removeEnvFiles,
  rowLevelSecurity,
  untickConsent,
  securityHeaders,
  sourceMapsOff,
  securityTxt,
  youtubeNoCookie,
  pageLanguage,
  allowZoom,
  verifyFile,
];

/** Every baseline ID a fixer can address. */
export const FIXABLE_IDS = ["SEC-02", "SEC-01", "MKT-03", "PRV-05", "SEC-10", "SEC-09", "SEC-15", "SEC-28", "CKS-20", "ACC-10", "ACC-11"];

/** Runs every fixer. Later fixers see earlier fixers' changes to the same file. */
export function planFixes(ctx: RepoContext, opts: FixOptions = {}): { fixes: FixResult[]; changes: FileChange[] } {
  const files = new Map(ctx.files.map((f) => [f.path, f.content]));
  const fixes: FixResult[] = [];
  for (const fixer of FIXERS) {
    const result = fixer(ctx, files, opts);
    if (!result) continue;
    fixes.push(result);
    for (const c of result.changes) {
      if (c.content === null) files.delete(c.path);
      else files.set(c.path, c.content);
    }
  }
  const final = new Map<string, FileChange>();
  for (const f of fixes) for (const c of f.changes) final.set(c.path, { path: c.path, content: c.content === null ? null : (files.get(c.path) ?? c.content) });
  return { fixes, changes: [...final.values()] };
}
