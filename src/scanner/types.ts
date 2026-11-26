// Shared types for the code scanner. No Next.js or browser imports here,
// so the same code can run on the scan server.

export type Severity = "high" | "med" | "low";

export type Finding = {
  /** Check ID from the compliance baseline, for example "SEC-02". */
  checkId: string;
  severity: Severity;
  title: string;
  /** What was found and why it matters, in plain English. */
  detail: string;
  /** How to fix it. */
  fix: string;
  file?: string;
  line?: number;
  /** Short, redacted excerpt. Never contains a full secret. */
  evidence?: string;
};

export type SourceFile = {
  /** Path relative to the repository root, with forward slashes. */
  path: string;
  content: string;
};

export type RepoContext = {
  files: SourceFile[];
  /** Parsed package.json at the repo root, if present. */
  packageJson?: {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
};

export type Check = {
  /** Short name used in logs and tests. */
  name: string;
  /** Baseline check IDs this check can report. */
  ids: string[];
  run(ctx: RepoContext): Finding[];
};
