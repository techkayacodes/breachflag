import { AREAS } from "@/lib/areas";

// The rules a rule change must pass before anyone sees it, and how we decide
// whether it affects someone's software. Pure functions, so they're tested.

export type UpdateSource = { title: string; url: string; publisher: string; official: boolean };

export type RegulationUpdate = {
  slug: string;
  title: string;
  summary: string;
  region: string;
  areas: string[];
  sources: UpdateSource[];
  published_on: string;
  effective_on: string | null;
};

const PREFIXES = new Set(AREAS.map((a) => a.prefix));

/** Only area prefixes BreachFlag actually checks. */
export function validAreas(areas: unknown): string[] {
  if (!Array.isArray(areas)) return [];
  return [...new Set(areas.filter((a): a is string => typeof a === "string").map((a) => a.toUpperCase()).filter((a) => PREFIXES.has(a)))];
}

/**
 * Cross-check: at least two sources from two different publishers, at least
 * one of them official, and the independent AI check must agree every claim
 * in the summary is backed by the sources.
 */
export function crossCheck(sources: UpdateSource[], verified: boolean): { ok: true } | { ok: false; reason: string } {
  const publishers = new Set(sources.map((s) => s.publisher.toLowerCase()));
  if (sources.length < 2 || publishers.size < 2) return { ok: false, reason: "Fewer than two independent sources" };
  if (!sources.some((s) => s.official)) return { ok: false, reason: "No official source" };
  if (!verified) return { ok: false, reason: "Summary not fully supported by the sources" };
  return { ok: true };
}

export type Claim = { claim: string; supported_by: number[] };

/**
 * Reads the independent checker's answer. Verified only when the checker says
 * everything is supported, every claim is backed by at least one official
 * source, and together the claims are backed by two different publishers.
 * Source numbers are 1-based positions in `sources`.
 */
export function judgeClaims(answer: { claims?: unknown; all_supported?: unknown } | null, sources: UpdateSource[]): boolean {
  if (!answer || answer.all_supported !== true || !Array.isArray(answer.claims) || !answer.claims.length) return false;
  const publishers = new Set<string>();
  for (const c of answer.claims as Claim[]) {
    const ids = Array.isArray(c?.supported_by) ? c.supported_by.filter((n) => Number.isInteger(n) && n >= 1 && n <= sources.length) : [];
    if (!ids.length) return false;
    if (!ids.some((n) => sources[n - 1].official)) return false;
    for (const n of ids) publishers.add(sources[n - 1].publisher.toLowerCase());
  }
  return publishers.size >= 2;
}

/** Plain text, no em or en dashes (house style), trimmed to a length. */
export function clean(s: unknown, max: number): string {
  return String(s ?? "")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function slugify(title: string, date: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
  return `${date.slice(0, 7)}-${base || "update"}`;
}

/**
 * Does this change touch an app? Yes when any check in one of its areas
 * applied to the app's latest scan (anything except "doesn't apply").
 * Returns null when we don't have a finished scan to judge from.
 */
export function affects(areas: string[], results: Record<string, string> | null | undefined): boolean | null {
  if (!results || !Object.keys(results).length) return null;
  if (!areas.length) return false;
  return Object.entries(results).some(([id, r]) => r !== "na" && areas.includes(id.split("-")[0]));
}

export type DatedUpdate = RegulationUpdate & { days_until: number | null };

const DAY = 86_400_000;
const dayStart = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);

/** Adds how many days until each change takes effect (null if no date or already in effect). */
export function withCountdown(items: RegulationUpdate[], now: Date): DatedUpdate[] {
  const today = dayStart(now.toISOString());
  return items.map((i) => {
    const d = i.effective_on ? Math.round((dayStart(i.effective_on) - today) / DAY) : null;
    return { ...i, days_until: d !== null && d > 0 ? d : null };
  });
}

/** Splits changes into ones still to take effect (soonest first) and the rest (newest first). */
export function splitUpcoming(items: DatedUpdate[]): { upcoming: DatedUpdate[]; latest: DatedUpdate[] } {
  const upcoming = items.filter((i) => i.days_until !== null).sort((a, b) => a.days_until! - b.days_until!);
  const latest = items.filter((i) => i.days_until === null).sort((a, b) => b.published_on.localeCompare(a.published_on));
  return { upcoming, latest };
}

/**
 * The one change for the banner at the top of the site: something taking
 * effect in the next 30 days (soonest first), otherwise anything published
 * in the last 14 days, otherwise nothing.
 */
export function pickBanner(items: DatedUpdate[], now: Date): { kind: "upcoming" | "new"; item: DatedUpdate } | null {
  const soon = items.filter((i) => i.days_until !== null && i.days_until <= 30).sort((a, b) => a.days_until! - b.days_until!)[0];
  if (soon) return { kind: "upcoming", item: soon };
  const cutoff = dayStart(now.toISOString()) - 14 * DAY;
  const fresh = items.filter((i) => dayStart(i.published_on) >= cutoff).sort((a, b) => b.published_on.localeCompare(a.published_on))[0];
  return fresh ? { kind: "new", item: fresh } : null;
}
