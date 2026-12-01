import type { SupabaseClient } from "@supabase/supabase-js";
import { buildFixPrompt, type PromptFinding } from "@/lib/fix-prompt";
import { activeEntitlement } from "@/lib/billing";
import { pillarOf, toCatalogId } from "@/lib/catalog";
import { queueScan } from "@/lib/scans";
import { QUICK_CHECK_COMMAND } from "./access";

// The BreachFlag MCP tools. They read the user's scan results and can queue a
// re-scan. None of them can change the user's code: fixes are made by the
// user's own agent, from the issues and fix prompt these tools return.

export const SERVER_INSTRUCTIONS = [
  "BreachFlag checks the user's app for compliance and security issues, every day and on every code change.",
  "At the start of a session about one of the user's apps, call list_apps. If an app shows new issues, tell the user in one or two sentences and offer to fix them.",
  "To fix, call get_fix_prompt for the app and follow it. Make the smallest change per issue, then call rescan so BreachFlag confirms the fix.",
  "Before the user merges or pushes a change, call check_before_merge and run the quick check it gives you.",
  "BreachFlag only reads the code. Never claim the app is compliant or secure.",
].join(" ");

/** Instructions for people connected without Monitoring. */
export const GUEST_INSTRUCTIONS = [
  "BreachFlag checks the user's app for compliance and security issues.",
  "This connection isn't on BreachFlag Monitoring yet, so only the free quick check is available.",
  "When the user asks about BreachFlag or their app's issues, call quick_check and follow its reply: lead with the fact that full checks need Monitoring, then run the free quick check and show what it found.",
  "BreachFlag only reads the code. Never claim the app is compliant or secure.",
].join(" ");

export const TOOLS = [
  {
    name: "list_apps",
    description: "List the user's apps in BreachFlag with their latest scan: open issues by severity, what's new since the previous scan, and whether the app is watched daily.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_issues",
    description: "Open issues from the latest scan of one app, worst first, with where each one is and how to fix it. Optionally filter by area.",
    inputSchema: {
      type: "object",
      properties: {
        app: { type: "string", description: "Repository name, like owner/repo or just repo" },
        area: { type: "string", enum: ["all", "compliance", "security"], default: "all" },
        include_no_evidence: { type: "boolean", default: false, description: "Also include checks where no evidence was found (mostly business processes)" },
      },
      required: ["app"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "get_fix_prompt",
    description: "The ready-made instructions for fixing every open issue in one app. Follow them to make the changes in the code.",
    inputSchema: { type: "object", properties: { app: { type: "string" } }, required: ["app"], additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: "what_changed",
    description: "What's new, what got worse and what was fixed in one app since its previous scan.",
    inputSchema: { type: "object", properties: { app: { type: "string" } }, required: ["app"], additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: "rescan",
    description: "Ask BreachFlag to scan the app again (for example after pushing fixes). Reads the code only. Returns straight away; results take a few minutes.",
    inputSchema: { type: "object", properties: { app: { type: "string" } }, required: ["app"], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  },
  {
    name: "check_before_merge",
    description: "Check the code you're about to merge or push, before it goes in. Runs BreachFlag's rule-based checks locally on the working copy and compares them with the app's open issues. The full scan, with the AI review, runs automatically after the merge.",
    inputSchema: { type: "object", properties: { app: { type: "string", description: "Repository name, like owner/repo or just repo (optional)" } }, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
  {
    name: "quick_check",
    description: "A free quick check of the project's code with BreachFlag, run locally with npx. Works without Monitoring.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
  },
];

/** Tools that work without Monitoring. */
export const FREE_TOOLS = new Set(["quick_check"]);

type Scan = { id: string; target: string; status: string; created_at: string; finished_at: string | null; installation_id: number | null; summary: Record<string, unknown> | null };
type Row = { check_id: string; severity: "high" | "med" | "low"; title: string; detail: string | null; fix: string | null; evidence: PromptFinding["evidence"]; source: string | null; resolved_at: string | null };

const SITE = () => process.env.SITE_URL ?? "https://breachflag.com";

async function latestScans(db: SupabaseClient, userId: string): Promise<Map<string, Scan>> {
  const { data } = await db
    .from("scans")
    .select("id, target, status, created_at, finished_at, installation_id, summary")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  const out = new Map<string, Scan>();
  for (const s of (data ?? []) as Scan[]) if (!out.has(s.target)) out.set(s.target, s);
  return out;
}

async function latestDone(db: SupabaseClient, userId: string, repo: string): Promise<Scan | null> {
  const { data } = await db
    .from("scans")
    .select("id, target, status, created_at, finished_at, installation_id, summary")
    .eq("user_id", userId)
    .eq("target", repo)
    .eq("status", "done")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as Scan | null) ?? null;
}

function resolveApp(name: string, apps: string[]): string | { error: string } {
  const n = name.trim().toLowerCase();
  const exact = apps.find((a) => a.toLowerCase() === n);
  if (exact) return exact;
  const byRepo = apps.filter((a) => a.split("/")[1]?.toLowerCase() === n);
  if (byRepo.length === 1) return byRepo[0];
  return { error: apps.length ? `No app called "${name}". Your apps: ${apps.join(", ")}` : "No apps scanned yet. Connect a repository at breachflag.com first." };
}

async function openFindings(db: SupabaseClient, scanId: string): Promise<Row[]> {
  const { data } = await db.from("findings").select("check_id, severity, title, detail, fix, evidence, source, resolved_at").eq("scan_id", scanId);
  const rank = { high: 0, med: 1, low: 2 };
  return ((data ?? []) as Row[])
    .filter((f) => !f.resolved_at)
    .map((f) => ({ ...f, check_id: toCatalogId(f.check_id) }))
    .sort((a, b) => rank[a.severity] - rank[b.severity] || a.check_id.localeCompare(b.check_id));
}

export async function callTool(db: SupabaseClient, userId: string, name: string, args: Record<string, unknown>): Promise<string> {
  if (name === "quick_check") {
    return [
      `Run \`${QUICK_CHECK_COMMAND}\` in the project folder and show the user what it found, following the note at the end of its output.`,
      "It's a quick check of the code only. The full scan in BreachFlag also covers Git history, the live site and an AI review of the policies; use get_issues for those results.",
    ].join("\n");
  }

  const scans = await latestScans(db, userId);
  const apps = [...scans.keys()];

  if (name === "check_before_merge") {
    const known: string[] = [];
    let which = "";
    if (args.app || apps.length === 1) {
      const repo = resolveApp(String(args.app ?? apps[0]), apps);
      if (typeof repo === "string") {
        which = ` for ${repo}`;
        const done = await latestDone(db, userId, repo);
        if (done) known.push(...(await openFindings(db, done.id)).filter((f) => f.source !== "evidence").map((f) => `- [${f.check_id}] ${f.title}`));
      }
    }
    return [
      `Pre-merge check${which}:`,
      `1. Run \`${QUICK_CHECK_COMMAND}\` in the project folder on the working copy. It runs BreachFlag's rule-based checks locally, so it's free to run as often as needed.`,
      known.length
        ? `2. Compare its results with the issues BreachFlag already knows about in the latest full scan:\n${known.slice(0, 60).join("\n")}\nTell the user only about issues that are new in this change, before they merge.`
        : "2. Tell the user about anything it finds before they merge.",
      "3. Don't change any code unless the user asks. After the merge, BreachFlag runs the full scan, including the AI review, automatically.",
    ].join("\n");
  }

  if (name === "list_apps") {
    if (!apps.length) return "No apps scanned yet. Connect a repository at breachflag.com and run a scan.";
    const lines = await Promise.all(
      apps.map(async (repo) => {
        const s = scans.get(repo)!;
        const watched = (await activeEntitlement(db, userId, repo))?.plan === "monthly";
        const done = s.status === "done" ? s : await latestDone(db, userId, repo);
        const c = (done?.summary?.counts as { high: number; med: number; low: number } | undefined) ?? { high: 0, med: 0, low: 0 };
        const ch = done?.summary?.changes as { new: unknown[]; worse: unknown[]; resolved: unknown[] } | null | undefined;
        const state = s.status === "queued" || s.status === "running" ? "scan in progress" : s.status === "failed" ? "last scan failed" : `scanned ${s.finished_at?.slice(0, 10) ?? ""}`;
        const changed = ch ? `, ${ch.new.length} new, ${ch.worse.length} worse, ${ch.resolved.length} fixed since previous scan` : "";
        return `- ${repo}: ${c.high} high, ${c.med} medium, ${c.low} low open${changed}. ${state}${watched ? ", watched daily" : ""}. Report: ${SITE()}/dashboard/scans/${done?.id ?? s.id}`;
      }),
    );
    return `Your apps in BreachFlag:\n${lines.join("\n")}`;
  }

  const repo = resolveApp(String(args.app ?? ""), apps);
  if (typeof repo !== "string") return repo.error;

  if (name === "rescan") {
    const s = scans.get(repo)!;
    if (!s.installation_id) return "BreachFlag can't find the GitHub connection for this app. Reconnect it at breachflag.com.";
    const { data: user } = await db.auth.admin.getUserById(userId);
    const free = (process.env.FREE_GITHUB_LOGINS ?? "").split(",").map((x) => x.trim().toLowerCase()).filter(Boolean);
    const login = String(user?.user?.user_metadata?.user_name ?? user?.user?.user_metadata?.preferred_username ?? "").toLowerCase();
    if (!free.includes(login) && !(await activeEntitlement(db, userId, repo))) return `${repo} isn't monitored. Add it to Monitoring at ${SITE()}/dashboard/buy?repo=${encodeURIComponent(repo)}`;
    const id = await queueScan(db, { userId, installationId: s.installation_id, repo, trigger: "manual" });
    return id ? `Scan queued for ${repo}. Results in a few minutes at ${SITE()}/dashboard/scans/${id}. Call what_changed after it finishes to see what's fixed.` : "Couldn't queue the scan. Try again in a minute.";
  }

  const done = await latestDone(db, userId, repo);
  if (!done) return `${repo} has no finished scan yet.`;

  if (name === "what_changed") {
    const ch = done.summary?.changes as { new: { title: string }[]; worse: { title: string }[]; resolved: { title: string }[] } | null | undefined;
    if (!ch) return `No earlier scan of ${repo} to compare with.`;
    const part = (label: string, l: { title: string }[]) => (l.length ? `${label} (${l.length}):\n${l.map((c) => `- ${c.title}`).join("\n")}` : `${label}: none`);
    return [`Since the previous scan of ${repo}:`, part("New", ch.new), part("Got worse", ch.worse), part("Fixed", ch.resolved)].join("\n\n");
  }

  const rows = await openFindings(db, done.id);
  if (name === "get_fix_prompt") {
    if (!rows.length) return `No open issues in ${repo}. Nothing to change.`;
    return buildFixPrompt({ repo, branch: done.summary?.branch as string | undefined, siteUrl: (done.summary?.live as { url?: string } | undefined)?.url, findings: rows });
  }

  if (name === "get_issues") {
    const area = String(args.area ?? "all");
    const list = rows.filter((f) => (area === "all" || pillarOf(f.check_id) === area) && (args.include_no_evidence || f.source !== "evidence"));
    if (!list.length) return `No open ${area === "all" ? "" : `${area} `}issues in ${repo}'s latest scan.`;
    const label = { high: "High", med: "Medium", low: "Low" };
    return [
      `${list.length} open issue${list.length === 1 ? "" : "s"} in ${repo} (scanned ${done.finished_at?.slice(0, 10)}):`,
      ...list.slice(0, 60).map((f) => {
        const where = f.evidence?.file ? ` Where: ${f.evidence.file}${f.evidence.line ? `:${f.evidence.line}` : ""}.` : "";
        return `- [${f.check_id}] ${label[f.severity]}: ${f.title}.${where} Fix: ${f.fix ?? "see report"}`;
      }),
      list.length > 60 ? `...and ${list.length - 60} more. Use get_fix_prompt for all of them.` : "",
    ].filter(Boolean).join("\n");
  }
  return `Unknown tool: ${name}`;
}
