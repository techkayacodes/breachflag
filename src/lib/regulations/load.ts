import "server-only";
import { cacheLife } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { pickBanner, splitUpcoming, withCountdown, type DatedUpdate, type RegulationUpdate } from "./gate";

const COLUMNS = "slug, title, summary, region, areas, sources, published_on, effective_on";

export type PublicRuleChanges = {
  /** Newest published first, every change. */
  all: DatedUpdate[];
  /** Still to take effect, soonest first. */
  upcoming: DatedUpdate[];
  /** Already in effect or no date given, newest first. */
  latest: DatedUpdate[];
  banner: ReturnType<typeof pickBanner>;
};

/**
 * Published rule changes for the public pages (landing page, /rule-changes
 * and the banner). Read with the public key, cached for an hour.
 */
export async function publicRuleChanges(): Promise<PublicRuleChanges> {
  "use cache";
  cacheLife("hours");
  const empty: PublicRuleChanges = { all: [], upcoming: [], latest: [], banner: null };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return empty;
  try {
    const res = await fetch(
      `${url}/rest/v1/regulation_updates?select=${encodeURIComponent(COLUMNS)}&status=eq.published&order=published_on.desc,created_at.desc&limit=100`,
      { headers: { apikey: key, authorization: `Bearer ${key}` } },
    );
    if (!res.ok) return empty;
    const now = new Date();
    const all = withCountdown((await res.json()) as RegulationUpdate[], now);
    return { all, ...splitUpcoming(all), banner: pickBanner(all, now) };
  } catch {
    return empty;
  }
}

/** All published rule changes, newest first, for the dashboard. */
export async function allRuleChanges(supabase: SupabaseClient, limit = 100): Promise<DatedUpdate[]> {
  const { data } = await supabase
    .from("regulation_updates")
    .select(COLUMNS)
    .eq("status", "published")
    .order("published_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<RegulationUpdate[]>();
  return withCountdown(data ?? [], new Date());
}

export function formatDay(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function countdown(days: number): string {
  return days === 1 ? "Takes effect tomorrow" : `Takes effect in ${days} days`;
}
