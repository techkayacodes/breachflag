// Remembers which repository someone arrived to scan (from the personal link the
// free `npx breachflag` check prints), across GitHub sign-in and app install, so
// the full scan can start on it by itself. Only ever a hint: the repository must
// still be one they shared with BreachFlag before anything is scanned.

export const WANTED_REPO_COOKIE = "bf_repo";

const REPO = /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/;

/** "owner/name" if it looks like a GitHub repository, otherwise null. */
export function cleanRepo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return REPO.test(v) && !v.includes("..") ? v : null;
}

export const WANTED_REPO_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 30,
};
