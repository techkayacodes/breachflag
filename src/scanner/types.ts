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
  /** Set on code text checks re-run on live pages, so the code's own result wins. */
  fromLiveText?: boolean;
  /** An evidence check that found nothing showing the check is handled. */
  noEvidence?: boolean;
};

export type SourceFile = {
  /** Path relative to the repository root, with forward slashes. */
  path: string;
  content: string;
};

export type LockPackage = {
  name: string;
  version: string;
  license?: string;
  dev: boolean;
};

export type ScanOptions = {
  /** Allow checks that call outside services (e.g. the OSV vulnerability database). */
  network?: boolean;
  fetch?: typeof fetch;
  /** Called as each check group finishes: its name and how many issues it found. */
  onCheck?: (name: string, found: number) => void;
  /** Called after the files are read. */
  onLoaded?: (files: number) => void;
};

export type RepoContext = {
  files: SourceFile[];
  /** Every file path in the repository, including binaries we don't read. */
  allPaths: string[];
  /** A few small binary files we inspect (PDFs). */
  binary?: { path: string; bytes: Buffer }[];
  /** Installed packages from package-lock.json, when present. */
  lockPackages: LockPackage[];
  options: ScanOptions;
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
  run(ctx: RepoContext): Finding[] | Promise<Finding[]>;
  /**
   * The IDs this check could actually evaluate for this repository, when that
   * is fewer than `ids` (for example, policy checks need a policy to read).
   * Defaults to all of `ids`.
   */
  coverage?(ctx: RepoContext): string[];
};
