import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Where sign-in lands. People who haven't connected GitHub yet go straight to
// the repository picker, so they never stop on an empty dashboard.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  const { data } = await supabase
    .from("github_installations")
    .select("id")
    .is("suspended_at", null)
    .limit(1);

  const next = data && data.length > 0 ? "/dashboard" : "/dashboard/connect";
  return NextResponse.redirect(new URL(next, request.url));
}
