"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { listInstallationRepos, uninstall } from "@/lib/github/app";
import { createAdminClient } from "@/lib/supabase/admin";
import { queueScan } from "@/lib/scans";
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

  const scanId = await queueScan(createAdminClient(), {
    userId: user.id,
    installationId,
    repo,
  });
  if (!scanId) redirect("/dashboard?scan=error");
  redirect(`/dashboard/scans/${scanId}`);
}

// Ticks an issue off (or back on) the to-do list.
export async function toggleResolved(formData: FormData) {
  const supabase = await createClient();
  const findingId = String(formData.get("finding_id") ?? "");
  const scanId = String(formData.get("scan_id") ?? "");
  const resolved = formData.get("resolved") === "1";

  // Row level security only returns findings from the user's own scans.
  const { data: finding } = await supabase
    .from("findings")
    .select("id, scan_id")
    .eq("id", findingId)
    .maybeSingle();
  if (!finding || finding.scan_id !== scanId) redirect("/dashboard");

  await createAdminClient()
    .from("findings")
    .update({ resolved_at: resolved ? new Date().toISOString() : null })
    .eq("id", findingId);
  revalidatePath(`/dashboard/scans/${scanId}`);
}

// Deletes the account: removes BreachFlag from their GitHub account, then
// deletes the user, which also deletes their connections, scans and findings.
export async function deleteAccount(formData: FormData) {
  if (String(formData.get("confirm") ?? "").trim().toLowerCase() !== "delete") {
    redirect("/dashboard/settings?error=confirm");
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = createAdminClient();
  const { data: installations } = await admin
    .from("github_installations")
    .select("id")
    .eq("user_id", user.id);
  for (const i of installations ?? []) {
    await uninstall(i.id as number).catch(() => undefined);
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) redirect("/dashboard/settings?error=delete");
  await supabase.auth.signOut();
  redirect("/?deleted=1");
}
