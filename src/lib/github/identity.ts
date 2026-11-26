import type { User } from "@supabase/supabase-js";

/** The GitHub user ID behind a Supabase user who signed in with GitHub. */
export function githubUserId(user: User): number | null {
  const identity = user.identities?.find((i) => i.provider === "github");
  const raw = identity?.identity_data?.provider_id ?? identity?.id;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function githubLogin(user: User): string | null {
  const data = user.identities?.find((i) => i.provider === "github")?.identity_data;
  const login = data?.user_name ?? data?.preferred_username;
  return typeof login === "string" ? login : null;
}
