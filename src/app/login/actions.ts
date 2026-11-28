"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cleanRepo, WANTED_REPO_COOKIE, WANTED_REPO_COOKIE_OPTIONS } from "@/lib/wanted-repo";

async function siteOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

// Sends the user to GitHub to sign in. GitHub sends them back to /auth/callback.
export async function signInWithGitHub() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: {
      redirectTo: `${await siteOrigin()}/auth/callback`,
      scopes: "read:user user:email",
    },
  });

  if (error || !data.url) {
    redirect("/login?error=start");
  }
  redirect(data.url);
}

// The homepage button: signed-in people carry on where they left off,
// everyone else signs in with GitHub first. When they came from the free
// check's personal link, the repository is remembered so the full scan can
// start on it by itself after sign-in.
export async function scanMyApp(formData?: FormData) {
  const repo = cleanRepo(formData?.get("repo"));
  if (repo) (await cookies()).set(WANTED_REPO_COOKIE, repo, WANTED_REPO_COOKIE_OPTIONS);
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (data?.claims) redirect("/dashboard/start");
  await signInWithGitHub();
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
