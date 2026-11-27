"use server";

import { redirect } from "next/navigation";
import { validStripeKey, validSupabaseRef, validSupabaseToken } from "@/connections";
import { connectionsConfigured, encrypt } from "@/lib/crypto";
import { listInstallationRepos } from "@/lib/github/app";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Saves or removes an optional read-only connection for one app. Only
// read-only key types are accepted: Supabase scoped tokens and Stripe
// restricted keys. Full-access keys are refused.

async function ownsRepo(repo: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: installs } = await supabase.from("github_installations").select("id");
  for (const i of installs ?? []) {
    const repos = await listInstallationRepos(i.id as number).catch(() => []);
    if (repos.some((r) => r.full_name === repo)) return user;
  }
  redirect("/dashboard");
}

const back = (repo: string, q: string) => redirect(`/dashboard/connections?repo=${encodeURIComponent(repo)}&done=${q}`);

export async function saveConnection(formData: FormData) {
  const repo = String(formData.get("repo") ?? "");
  const provider = String(formData.get("provider") ?? "");
  const user = await ownsRepo(repo);
  if (!connectionsConfigured()) back(repo, "not-configured");
  let secret = "";
  let meta: Record<string, string> = {};
  if (provider === "supabase") {
    secret = String(formData.get("token") ?? "").trim();
    const ref = String(formData.get("ref") ?? "").trim().replace(/^https:\/\//, "").replace(/\.supabase\.co.*$/, "");
    if (secret.startsWith("sbp_") && !secret.startsWith("sbp_fc")) back(repo, "supabase-full");
    if (!validSupabaseToken(secret) || !validSupabaseRef(ref)) back(repo, "supabase-bad");
    meta = { ref };
  } else if (provider === "stripe") {
    secret = String(formData.get("key") ?? "").trim();
    if (/^sk_(live|test)_/.test(secret)) back(repo, "stripe-full");
    if (!validStripeKey(secret)) back(repo, "stripe-bad");
  } else back(repo, "error");
  const { error } = await createAdminClient()
    .from("provider_connections")
    .upsert({ user_id: user.id, repo, provider, secret_enc: encrypt(secret), meta, last_error: null }, { onConflict: "user_id,repo,provider" });
  back(repo, error ? "error" : `added-${provider}`);
}

export async function removeConnection(formData: FormData) {
  const repo = String(formData.get("repo") ?? "");
  const provider = String(formData.get("provider") ?? "");
  const user = await ownsRepo(repo);
  await createAdminClient().from("provider_connections").delete().eq("user_id", user.id).eq("repo", repo).eq("provider", provider);
  back(repo, "removed");
}
