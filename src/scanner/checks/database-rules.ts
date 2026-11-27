import { lineOf } from "../files";
import type { Check, Finding } from "../types";

const CREATE_TABLE =
  /create\s+table\s+(?:if\s+not\s+exists\s+)?(?:"?([a-z_]\w*)"?\.)?"?([a-z_]\w*)"?/gi;
const ENABLE_RLS =
  /alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?(?:"?([a-z_]\w*)"?\.)?"?([a-z_]\w*)"?\s+enable\s+row\s+level\s+security/gi;
const DISABLE_RLS =
  /alter\s+table\s+(?:only\s+)?(?:if\s+exists\s+)?(?:"?([a-z_]\w*)"?\.)?"?([a-z_]\w*)"?\s+disable\s+row\s+level\s+security/gi;
const OPEN_POLICY = /create\s+policy[\s\S]{0,400}?using\s*\(\s*true\s*\)/gi;
const OPEN_FIREBASE = /allow\s+(?:read|write|read\s*,\s*write|write\s*,\s*read)\s*(?::\s*if\s+true\s*)?;/gi;

function isPublic(schema: string | undefined): boolean {
  return !schema || schema.toLowerCase() === "public";
}

export const databaseRulesCheck: Check = {
  name: "database-rules",
  ids: ["SEC-01", "DAT-13"],
  run(ctx) {
    const findings: Finding[] = [];
    // Row level security only matters when the database is reachable from the
    // browser, which is how Supabase works. Plain Postgres behind a server is fine.
    const usesSupabase =
      ctx.allPaths.some((p) => /(^|\/)supabase\/(config\.toml|migrations\/)/.test(p)) ||
      Object.keys({ ...(ctx.packageJson?.dependencies ?? {}), ...(ctx.packageJson?.devDependencies ?? {}) }).some((d) =>
        d.startsWith("@supabase/"),
      );
    const sqlFiles = usesSupabase ? ctx.files.filter((f) => f.path.toLowerCase().endsWith(".sql")) : [];

    const created = new Map<string, { file: string; line: number }>();
    const enabled = new Set<string>();
    const disabled = new Map<string, { file: string; line: number }>();

    for (const f of sqlFiles) {
      for (const m of f.content.matchAll(CREATE_TABLE)) {
        if (!isPublic(m[1])) continue;
        const t = m[2].toLowerCase();
        if (!created.has(t)) created.set(t, { file: f.path, line: lineOf(f.content, m.index ?? 0) });
      }
      for (const m of f.content.matchAll(ENABLE_RLS)) {
        if (isPublic(m[1])) enabled.add(m[2].toLowerCase());
      }
      for (const m of f.content.matchAll(DISABLE_RLS)) {
        if (isPublic(m[1])) disabled.set(m[2].toLowerCase(), { file: f.path, line: lineOf(f.content, m.index ?? 0) });
      }
      for (const m of f.content.matchAll(OPEN_POLICY)) {
        findings.push({
          checkId: "SEC-01",
          severity: "high",
          title: "Database policy lets everyone through",
          detail: `A row level security policy in ${f.path} uses "using (true)", which allows the action for every row. If it applies to signed-out or all users, the table is effectively public.`,
          fix: "Limit the policy to the rows the user owns, for example using ((select auth.uid()) = user_id), and restrict it to the authenticated role.",
          file: f.path,
          line: lineOf(f.content, m.index ?? 0),
          evidence: m[0].replace(/\s+/g, " ").slice(0, 120),
        });
      }
    }

    for (const [table, where] of created) {
      if (enabled.has(table)) continue;
      findings.push({
        checkId: "SEC-01",
        severity: "high",
        title: `Table "${table}" has no row level security`,
        detail: `The table ${table} is created without row level security being switched on. In Supabase, anyone with your public key, which is in every visitor's browser, can then read and change every row.`,
        fix: `Add "alter table public.${table} enable row level security;" and create policies that only let each user reach their own rows.`,
        file: where.file,
        line: where.line,
      });
    }

    for (const [table, where] of disabled) {
      findings.push({
        checkId: "SEC-01",
        severity: "high",
        title: `Row level security switched off for "${table}"`,
        detail: `A migration disables row level security on ${table}, leaving it open to anyone with the public key.`,
        fix: `Re-enable it with "alter table public.${table} enable row level security;" and add policies for each action.`,
        file: where.file,
        line: where.line,
      });
    }

    for (const f of ctx.files) {
      if (!/(^|\/)(firestore|storage|database)\.rules$|\.rules$/.test(f.path)) continue;
      for (const m of f.content.matchAll(OPEN_FIREBASE)) {
        findings.push({
          checkId: "DAT-13",
          severity: "high",
          title: "Firebase rules allow anyone to read or write",
          detail: `${f.path} contains a rule that allows access with no condition, so anyone can reach that data.`,
          fix: "Require sign-in and ownership, for example: allow read, write: if request.auth != null && request.auth.uid == userId;",
          file: f.path,
          line: lineOf(f.content, m.index ?? 0),
          evidence: m[0],
        });
      }
    }

    return findings;
  },
};
