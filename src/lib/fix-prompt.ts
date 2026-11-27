// Builds one prompt the user pastes into their own coding agent (Claude,
// Cursor, Lovable, Bolt, Replit, v0). BreachFlag never changes their code:
// it only reads it, so the agent does the fixing and the user reviews it.
// Evidence excerpts are already redacted by the scanner, so no secret
// ever ends up in the prompt.

export type PromptFinding = {
  check_id: string;
  severity: "high" | "med" | "low";
  title: string;
  detail: string | null;
  fix: string | null;
  evidence: { file: string | null; line: number | null; excerpt: string | null } | null;
  source: string | null;
};

const ORDER = { high: 0, med: 1, low: 2 } as const;
const LABEL = { high: "High", med: "Medium", low: "Low" } as const;
const MAX_EXCERPT = 200;

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function item(f: PromptFinding, n: number): string {
  const lines = [`${n}. [${f.check_id}] ${clean(f.title)} (${LABEL[f.severity]})`];
  if (f.evidence?.file) {
    lines.push(`   Where: ${f.evidence.file}${f.evidence.line ? `, line ${f.evidence.line}` : ""}`);
  } else if (f.source === "live") {
    lines.push("   Where: found on the live site");
  }
  if (f.evidence?.excerpt) {
    const ex = clean(f.evidence.excerpt);
    lines.push(`   Found: ${ex.length > MAX_EXCERPT ? `${ex.slice(0, MAX_EXCERPT)}…` : ex}`);
  }
  if (f.detail) lines.push(`   Why it matters: ${clean(f.detail)}`);
  if (f.fix) lines.push(`   How to fix: ${clean(f.fix)}`);
  return lines.join("\n");
}

export function buildFixPrompt({
  repo,
  branch,
  siteUrl,
  findings,
}: {
  repo: string;
  branch?: string | null;
  siteUrl?: string | null;
  findings: PromptFinding[];
}): string {
  const sorted = [...findings].sort((a, b) => ORDER[a.severity] - ORDER[b.severity] || a.check_id.localeCompare(b.check_id));
  const code = sorted.filter((f) => f.source !== "evidence");
  const owner = sorted.filter((f) => f.source === "evidence");

  const parts: string[] = [
    `You are working on my app${repo ? ` (${repo}${branch ? `, branch ${branch}` : ""})` : ""}.${siteUrl ? ` The live site is ${siteUrl}.` : ""}`,
    "A BreachFlag scan found the compliance and security issues below. Please fix them in the code.",
    "",
    "How to work:",
    "- Go in order. High issues first.",
    "- Make the smallest change that fixes each issue. Keep my existing style and don't change how features work.",
    "- If a secret or key was committed, remove it from the code, load it from an environment variable, add the file to .gitignore, and tell me which keys I need to rotate. Rotating keys can't be done in code.",
    "- For database access rules (for example Supabase row level security), add a new migration. Never delete or rewrite existing data.",
    "- For legal text such as a privacy policy, cookie notice or terms, write a clear draft and mark anything you can't know from the code (company name, address, retention periods) as [CHECK] instead of guessing.",
    "- If a fix needs a decision from me, or you're unsure, skip it and say why rather than guessing.",
    "- When you're done, list each issue ID with what you changed, or why you left it.",
  ];

  if (code.length) {
    parts.push("", `Issues to fix (${code.length}):`, "", code.map((f, i) => item(f, i + 1)).join("\n\n"));
  }
  if (owner.length) {
    parts.push(
      "",
      `For these, the scan found no evidence they're handled (${owner.length}). Many are about how I run the business, not the code. Fix what belongs in the app (for example a page, a link, a setting or a documented process in the repo). List the rest back to me as my to-do list:`,
      "",
      owner.map((f, i) => item(f, code.length + i + 1)).join("\n\n"),
    );
  }
  if (!code.length && !owner.length) {
    parts.push("", "No open issues. Nothing to change.");
  }
  return parts.join("\n");
}
