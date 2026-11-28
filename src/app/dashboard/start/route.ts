import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { startWantedScan } from "@/lib/start-wanted";
import { cleanRepo, WANTED_REPO_COOKIE } from "@/lib/wanted-repo";

// Where sign-in lands. People who haven't connected GitHub yet go straight to
// the repository picker, so they never stop on an empty dashboard. Anyone who
// came to scan a particular repository (the free check's personal link) goes
// straight into its full scan once it's shared with BreachFlag.
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  const { data } = await supabase.from("github_installations").select("id").is("suspended_at", null);
  const installationIds = (data ?? []).map((i) => i.id as number);

  const wanted = cleanRepo(request.cookies.get(WANTED_REPO_COOKIE)?.value);
  if (wanted && installationIds.length) {
    const next = await startWantedScan(createAdminClient(), user, wanted, installationIds);
    if (next) {
      const res = NextResponse.redirect(new URL(next, request.url));
      res.cookies.delete({ name: WANTED_REPO_COOKIE, path: "/" });
      return res;
    }
    // Not shared yet: GitHub's install page lets them add it to BreachFlag.
    return NextResponse.redirect(new URL("/dashboard/connect", request.url));
  }

  const next = installationIds.length > 0 ? "/dashboard" : "/dashboard/connect";
  return NextResponse.redirect(new URL(next, request.url));
}
