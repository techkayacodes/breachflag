"use server";

import { redirect } from "next/navigation";
import { listInstallationRepos } from "@/lib/github/app";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Queues a scan of one repository. The scan server on Railway picks it up.
export async function startScan(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const installationId = Number(formData.get("installation_id"));
  const repo = String(formData.get("repo") ?? "");

  // The installation must be this user's (row level security only returns their own).
  const { data: installation } = await supabase
    .from("github_installations")
    .select("id")
    .eq("id", installationId)
    .maybeSingle();
  if (!installation) redirect("/dashboard?scan=error");

  // And the repository must be one they shared with BreachFlag on GitHub.
  const repos = await listInstallationRepos(installationId).catch(() => []);
  if (!repos.some((r) => r.full_name === repo)) redirect("/dashboard?scan=error");

  const admin = createAdminClient();
  const { data: active } = await admin
    .from("scans")
    .select("id")
    .eq("user_id", user.id)
    .eq("target", repo)
    .in("status", ["queued", "running"])
    .maybeSingle();
  if (active) redirect(`/dashboard/scans/${active.id}`);

  const { data: scan, error } = await admin
    .from("scans")
    .insert({
      user_id: user.id,
      target_type: "repo",
      target: repo,
      level: "full",
      status: "queued",
      installation_id: installationId,
    })
    .select("id")
    .single();
  if (error || !scan) redirect("/dashboard?scan=error");

  redirect(`/dashboard/scans/${scan.id}`);
}
