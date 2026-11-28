import "server-only";
import { notFound, redirect } from "next/navigation";
import { findApp, listApps } from "@/lib/dashboard-data";
import { createClient } from "@/lib/supabase/server";

export type AppParams = Promise<{ owner: string; name: string }>;

/** The signed-in user and the app in the URL, which must be one they shared with BreachFlag. */
export async function loadApp(params: AppParams) {
  const { owner, name } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { apps } = await listApps(supabase);
  const app = findApp(apps, decodeURIComponent(owner), decodeURIComponent(name));
  if (!app) notFound();
  return { supabase, user, app, repo: app.repo.full_name };
}
