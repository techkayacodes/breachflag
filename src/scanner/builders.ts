import type { RepoContext } from "./types";

// Which AI building tools an app was made with, from the traces they leave
// in a repository. Used for anonymous statistics (which builders' apps have
// which issues), never shown as a finding.

const BUILDERS: { name: string; deps?: RegExp; paths?: RegExp; text?: RegExp }[] = [
  { name: "Lovable", deps: /^lovable-tagger$/, text: /lovable\.(app|dev)|gptengineer/i },
  { name: "Base44", deps: /^@base44\//, text: /base44\.(app|com)/i },
  { name: "Bolt", paths: /^\.bolt\//, text: /bolt\.new/i },
  { name: "v0", text: /v0\.(dev|app)/i },
  { name: "Replit", paths: /^(\.replit|replit\.nix)$/ },
  { name: "Cursor", paths: /^(\.cursor\/|\.cursorrules$)/ },
  { name: "Claude Code", paths: /^(CLAUDE\.md|\.claude\/)/ },
  { name: "Windsurf", paths: /^(\.windsurfrules$|\.windsurf\/)/ },
  { name: "Copilot", paths: /^\.github\/copilot-instructions\.md$/ },
];

export function detectBuilders(ctx: RepoContext): string[] {
  const deps = Object.keys({ ...(ctx.packageJson?.dependencies ?? {}), ...(ctx.packageJson?.devDependencies ?? {}) });
  // Only small, likely places for the text signals: config, HTML and READMEs.
  const text = ctx.files
    .filter((f) => /(^|\/)(index\.html|README\.md|package\.json|vite\.config\.[jt]s|\.env\.example)$/i.test(f.path))
    .map((f) => f.content)
    .join("\n");
  return BUILDERS.filter(
    (b) =>
      (b.deps && deps.some((d) => b.deps!.test(d))) ||
      (b.paths && ctx.allPaths.some((p) => b.paths!.test(p))) ||
      (b.text && b.text.test(text)),
  ).map((b) => b.name);
}
