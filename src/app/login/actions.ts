"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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
// everyone else signs in with GitHub first.
export async function scanMyApp() {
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
