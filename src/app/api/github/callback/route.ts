import { NextResponse, type NextRequest } from "next/server";
import { getInstallation, listInstallationRepos } from "@/lib/github/app";
import { githubUserId } from "@/lib/github/identity";
import { STATE_COOKIE } from "@/lib/github/state";
import { queueScan } from "@/lib/scans";
import { canScan } from "@/lib/billing";
import { inCustomerView } from "@/lib/customer-view";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { startWantedScan } from "@/lib/start-wanted";
import { cleanRepo, WANTED_REPO_COOKIE } from "@/lib/wanted-repo";

// GitHub sends the user here after they install BreachFlag or change which
// repositories it can see. We only save the connection after checking that
// the installation belongs to the signed-in user's own GitHub account.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const go = (path: string) => {
    const res = NextResponse.redirect(`${origin}${path}`);
    res.cookies.delete({ name: STATE_COOKIE, path: "/api/github" });
    if (wanted) res.cookies.delete({ name: WANTED_REPO_COOKIE, path: "/" });
    return res;
  };
  const done = (status: string) => go(`/dashboard?github=${status}`);
  // The repository they came to scan (from the free check's personal link), if any.
  const wanted = cleanRepo(request.cookies.get(WANTED_REPO_COOKIE)?.value);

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
  if (existing?.user_id === user.id) {
    const next = wanted ? await startWantedScan(admin, user, wanted, [installationId]) : null;
    return next ? go(next) : done("updated");
  }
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

  // They came to scan a particular repository and shared it: start that one.
  if (wanted) {
    const next = await startWantedScan(admin, user, wanted, [installation.id]);
    if (next) return go(next);
  }

  // One repository shared: start scanning it straight away and show the report.
  const repos = await listInstallationRepos(installation.id).catch(() => []);
  if (repos.length === 1 && !(await canScan(admin, user, repos[0].full_name, await inCustomerView(user)))) {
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
