import "server-only";
import { cacheLife } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RegulationUpdate } from "./gate";

const COLUMNS = "slug, title, summary, region, areas, sources, published_on, effective_on";

/** The newest published rule changes, for the landing page. Cached for an hour. */
export async function latestRuleChanges(limit = 3): Promise<RegulationUpdate[]> {
  "use cache";
  cacheLife("hours");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return [];
  try {
    const res = await fetch(
      `${url}/rest/v1/regulation_updates?select=${encodeURIComponent(COLUMNS)}&status=eq.published&order=published_on.desc,created_at.desc&limit=${limit}`,
      { headers: { apikey: key, authorization: `Bearer ${key}` } },
    );
    if (!res.ok) return [];
    return (await res.json()) as RegulationUpdate[];
  } catch {
    return [];
  }
}

/** All published rule changes, newest first, for the dashboard. */
export async function allRuleChanges(supabase: SupabaseClient, limit = 50): Promise<RegulationUpdate[]> {
  const { data } = await supabase
    .from("regulation_updates")
    .select(COLUMNS)
    .eq("status", "published")
    .order("published_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit)
    .returns<RegulationUpdate[]>();
  return data ?? [];
}

export function formatDay(iso: string): string {
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
