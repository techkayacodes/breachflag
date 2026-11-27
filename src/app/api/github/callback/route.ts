import { NextResponse, type NextRequest } from "next/server";
import { getInstallation, listInstallationRepos } from "@/lib/github/app";
import { githubUserId } from "@/lib/github/identity";
import { STATE_COOKIE } from "@/lib/github/state";
import { queueScan } from "@/lib/scans";
import { canScan } from "@/lib/billing";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// GitHub sends the user here after they install BreachFlag or change which
// repositories it can see. We only save the connection after checking that
// the installation belongs to the signed-in user's own GitHub account.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const done = (status: string) => {
    const res = NextResponse.redirect(`${origin}/dashboard?github=${status}`);
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/github" });
    return res;
  };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(`${origin}/login`);

  const installationId = Number(searchParams.get("installation_id"));
  if (!Number.isSafeInteger(installationId) || installationId <= 0) return done("error");

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("github_installations")
    .select("user_id")
    .eq("id", installationId)
    .maybeSingle();

  // Repository list changed on an installation this user already owns.
  if (existing?.user_id === user.id) return done("updated");
  if (existing) return done("taken");

  // New installation: the state must match the one we set when they clicked Connect.
  const state = searchParams.get("state");
  const expected = request.cookies.get(STATE_COOKIE)?.value;
  if (!state || !expected || state !== expected) return done("expired");

  let installation;
  try {
    installation = await getInstallation(installationId);
  } catch {
    return done("error");
  }
  if (!installation.account) return done("error");

  if (installation.account.type === "Organization") return done("organisation");
  if (installation.account.id !== githubUserId(user)) return done("mismatch");

  const { error } = await admin.from("github_installations").insert({
    id: installation.id,
    user_id: user.id,
    account_id: installation.account.id,
    account_login: installation.account.login,
    account_type: installation.account.type,
    suspended_at: installation.suspended_at,
  });
  if (error) return done("error");

  // One repository shared: start scanning it straight away and show the report.
  const repos = await listInstallationRepos(installation.id).catch(() => []);
  if (repos.length === 1 && !(await canScan(admin, user, repos[0].full_name))) {
    const res = NextResponse.redirect(`${origin}/dashboard/buy?repo=${encodeURIComponent(repos[0].full_name)}`);
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/github" });
    return res;
  }
  if (repos.length === 1) {
    const scanId = await queueScan(admin, {
      userId: user.id,
      installationId: installation.id,
      repo: repos[0].full_name,
    });
    if (scanId) {
      const res = NextResponse.redirect(`${origin}/dashboard/scans/${scanId}`);
      res.cookies.delete({ name: STATE_COOKIE, path: "/api/github" });
      return res;
    }
  }

  return done("connected");
}
