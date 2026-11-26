import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { appSlug } from "@/lib/github/app";
import { STATE_COOKIE } from "@/lib/github/state";
import { createClient } from "@/lib/supabase/server";

// Starts "Connect GitHub". A random value in a cookie is checked when GitHub
// sends the user back, so nobody can link their app to someone else's account.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const state = randomBytes(24).toString("base64url");
  const url = new URL(`https://github.com/apps/${appSlug()}/installations/new`);
  url.searchParams.set("state", state);

  const res = NextResponse.redirect(url);
  res.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/api/github",
    maxAge: 60 * 30,
  });
  return res;
}
