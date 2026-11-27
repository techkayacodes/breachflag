"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { listInstallationRepos, uninstall } from "@/lib/github/app";
import { createAdminClient } from "@/lib/supabase/admin";
import { queueScan } from "@/lib/scans";
import { canScan, customerFor, grantFromSession, PLANS, priceId, stripe, type PlanId } from "@/lib/billing";
import { headers } from "next/headers";
import { verifySite } from "@/lib/site-verify";
import { QUESTION_CHECK_IDS, QUESTIONS, questionFindings, step1Complete, type Answers } from "@/lib/questions";
import { hostIsPublic, normaliseSiteUrl } from "@/lib/url-safety";
import { randomBytes } from "node:crypto";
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

  const admin = createAdminClient();
  if (!(await canScan(admin, user, repo))) redirect(`/dashboard/buy?repo=${encodeURIComponent(repo)}`);
  const scanId = await queueScan(admin, {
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

  const { data: subs } = await admin
    .from("entitlements")
    .select("stripe_subscription_id")
    .eq("user_id", user.id)
    .not("stripe_subscription_id", "is", null);
  for (const s of subs ?? []) {
    await stripe()
      .subscriptions.cancel(s.stripe_subscription_id as string)
      .catch(() => undefined);
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) redirect("/dashboard/settings?error=delete");
  await supabase.auth.signOut();
  redirect("/?deleted=1");
}

/** True if the repository is shared with BreachFlag on one of the user's GitHub connections. */
async function ownsRepo(repo: string): Promise<boolean> {
  const supabase = await createClient();
  const { data: installations } = await supabase.from("github_installations").select("id").is("suspended_at", null);
  for (const i of installations ?? []) {
    const repos = await listInstallationRepos(i.id as number).catch(() => []);
    if (repos.some((r) => r.full_name === repo)) return true;
  }
  return false;
}

function sitePage(repo: string, status?: string) {
  return `/dashboard/site?repo=${encodeURIComponent(repo)}${status ? `&status=${status}` : ""}`;
}

// Saves the live site address for an app and issues a fresh verification code.
export async function saveSite(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const repo = String(formData.get("repo") ?? "");
  if (!(await ownsRepo(repo))) redirect("/dashboard");

  const url = normaliseSiteUrl(String(formData.get("url") ?? ""));
  if (!url) redirect(sitePage(repo, "badurl"));
  if (!(await hostIsPublic(url.hostname))) redirect(sitePage(repo, "unreachable"));

  const admin = createAdminClient();
  const { data: existing } = await admin
    .from("sites")
    .select("url, token")
    .eq("user_id", user.id)
    .eq("repo", repo)
    .maybeSingle();
  const same = existing?.url === url.href;
  const { error } = await admin.from("sites").upsert(
    {
      user_id: user.id,
      repo,
      url: url.href,
      token: same ? existing.token : `bf-${randomBytes(18).toString("base64url")}`,
      verified_at: same ? undefined : null,
    },
    { onConflict: "user_id,repo" },
  );
  if (error) redirect(sitePage(repo, "error"));
  redirect(sitePage(repo));
}

// Checks the verification file or tag is live on the site.
export async function checkSite(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const repo = String(formData.get("repo") ?? "");
  const { data: site } = await supabase
    .from("sites")
    .select("id, url, token")
    .eq("repo", repo)
    .maybeSingle();
  if (!site) redirect(sitePage(repo));
  const ok = await verifySite(site.url as string, site.token as string);
  if (!ok) redirect(sitePage(repo, "notfound"));
  await createAdminClient().from("sites").update({ verified_at: new Date().toISOString() }).eq("id", site.id);
  redirect(sitePage(repo, "verified"));
}

// Removes the live site from an app.
export async function removeSite(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const repo = String(formData.get("repo") ?? "");
  await createAdminClient().from("sites").delete().eq("user_id", user.id).eq("repo", repo);
  redirect("/dashboard");
}

// Saves questionnaire answers for an app, then updates the latest report.
export async function saveAnswers(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const repo = String(formData.get("repo") ?? "");
  const step = Number(formData.get("step"));
  if (!(await ownsRepo(repo))) redirect("/dashboard");

  const { data: existing } = await supabase.from("app_answers").select("answers").eq("repo", repo).maybeSingle();
  const answers: Answers = { ...((existing?.answers as Answers) ?? {}) };
  for (const q of QUESTIONS.filter((x) => x.step === step)) {
    const allowed = new Set(q.options.map((o) => o.value));
    if (q.multi) {
      let values = formData.getAll(q.id).map(String).filter((v) => allowed.has(v));
      if (values.includes("none") && values.length > 1) values = values.filter((v) => v !== "none");
      answers[q.id] = values;
    } else {
      const v = String(formData.get(q.id) ?? "");
      if (allowed.has(v)) answers[q.id] = v;
      else delete answers[q.id];
    }
  }

  const admin = createAdminClient();
  await admin
    .from("app_answers")
    .upsert({ user_id: user.id, repo, answers, updated_at: new Date().toISOString() }, { onConflict: "user_id,repo" });

  // Refresh the question findings on the latest finished scan of this app.
  const { data: latest } = await admin
    .from("scans")
    .select("id, summary")
    .eq("user_id", user.id)
    .eq("target", repo)
    .eq("status", "done")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest) {
    await admin.from("findings").delete().eq("scan_id", latest.id).eq("source", "questions");
    const rows = questionFindings(answers).map((f) => ({
      scan_id: latest.id,
      check_id: f.checkId,
      severity: f.severity,
      title: f.title,
      detail: f.detail,
      fix: f.fix,
      evidence: null,
      source: "questions",
    }));
    if (rows.length) await admin.from("findings").insert(rows);
    const { data: all } = await admin.from("findings").select("severity").eq("scan_id", latest.id);
    const counts = { high: 0, med: 0, low: 0 } as Record<string, number>;
    for (const f of all ?? []) counts[f.severity as string]++;
    await admin
      .from("scans")
      .update({
        summary: {
          ...(latest.summary as object),
          counts,
          questions: true,
          checksRun:
            ((latest.summary as { checksRun?: number })?.checksRun ?? 0) +
            ((latest.summary as { questions?: boolean })?.questions ? 0 : QUESTION_CHECK_IDS.length),
        },
      })
      .eq("id", latest.id);
  }

  if (step === 1) {
    redirect(`/dashboard/questions?repo=${encodeURIComponent(repo)}&step=${step1Complete(answers) ? 2 : "1&error=incomplete"}`);
  }
  redirect(latest ? `/dashboard/scans/${latest.id}?answered=1` : "/dashboard");
}

// Records an item on the "to confirm" checklist as fine, needing work, or unset.
export async function setConfirmation(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const repo = String(formData.get("repo") ?? "");
  const checkId = String(formData.get("check_id") ?? "");
  const status = String(formData.get("status") ?? "");
  const back = String(formData.get("back") ?? "/dashboard");
  if (!/^[A-Z]{3}-\d{2}$/.test(checkId) || !["ok", "issue", "clear"].includes(status)) redirect(back);
  if (!/^\/dashboard\/scans\/[0-9a-f-]{36}$/.test(back)) redirect("/dashboard");

  const { data: existing } = await supabase
    .from("app_answers")
    .select("answers, confirmations")
    .eq("repo", repo)
    .maybeSingle();
  if (!existing && !(await ownsRepo(repo))) redirect("/dashboard");
  const confirmations = { ...((existing?.confirmations as Record<string, string>) ?? {}) };
  if (status === "clear") delete confirmations[checkId];
  else confirmations[checkId] = status;

  await createAdminClient()
    .from("app_answers")
    .upsert(
      {
        user_id: user.id,
        repo,
        answers: existing?.answers ?? {},
        confirmations,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,repo" },
    );
  revalidatePath(back);
}

// Queues "Fix everything we can" for a finished scan.
export async function requestFix(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const scanId = String(formData.get("scan_id") ?? "");
  const { data: scan } = await supabase
    .from("scans")
    .select("id, target, status, installation_id")
    .eq("id", scanId)
    .maybeSingle();
  if (!scan || scan.status !== "done" || !scan.installation_id) redirect("/dashboard");

  const admin = createAdminClient();
  const { data: active } = await admin
    .from("fix_jobs")
    .select("id")
    .eq("scan_id", scan.id)
    .in("status", ["queued", "running"])
    .limit(1)
    .maybeSingle();
  if (!active) {
    await admin.from("fix_jobs").insert({
      user_id: user.id,
      scan_id: scan.id,
      repo: scan.target,
      installation_id: scan.installation_id,
    });
  }
  revalidatePath(`/dashboard/scans/${scan.id}`);
}

async function origin(): Promise<string> {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

// Sends the user to Stripe Checkout for a plan for one app.
export async function startCheckout(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const repo = String(formData.get("repo") ?? "");
  const plan = String(formData.get("plan") ?? "") as PlanId;
  if (!(plan in PLANS) || !(await ownsRepo(repo))) redirect("/dashboard");

  const admin = createAdminClient();
  const base = await origin();
  let url: string | null = null;
  try {
    const customer = await customerFor(admin, user);
    const session = await stripe().checkout.sessions.create({
      mode: PLANS[plan].mode,
      customer,
      client_reference_id: user.id,
      line_items: [{ price: priceId(plan), quantity: 1 }],
      metadata: { user_id: user.id, repo, plan },
      ...(PLANS[plan].mode === "subscription"
        ? { subscription_data: { metadata: { user_id: user.id, repo, plan } } }
        : { payment_intent_data: { metadata: { user_id: user.id, repo, plan } } }),
      automatic_tax: { enabled: process.env.STRIPE_AUTOMATIC_TAX === "true" },
      ...(process.env.STRIPE_AUTOMATIC_TAX === "true" ? { customer_update: { address: "auto" as const } } : {}),
      consent_collection: { terms_of_service: "required" },
      custom_text: {
        terms_of_service_acceptance: {
          message:
            "I agree to the [Terms](https://breachflag.com/terms) and ask for my scan to start straight away. I understand I lose my 14-day right to cancel once the service has been fully provided.",
        },
      },
      success_url: `${base}/dashboard/buy/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/dashboard/buy?repo=${encodeURIComponent(repo)}&cancelled=1`,
    });
    url = session.url;
  } catch {
    url = null;
  }
  redirect(url ?? `/dashboard/buy?repo=${encodeURIComponent(repo)}&error=checkout`);
}

// Opens Stripe's billing portal to manage or cancel subscriptions.
export async function openBillingPortal() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  let url: string | null = null;
  try {
    const session = await stripe().billingPortal.sessions.create({
      customer: await customerFor(createAdminClient(), user),
      return_url: `${await origin()}/dashboard/settings`,
    });
    url = session.url;
  } catch {
    url = null;
  }
  redirect(url ?? "/dashboard/settings?error=billing");
}

/** After Checkout: record the purchase (in case the webhook is slow) and start the scan. */
export async function finishCheckout(sessionId: string): Promise<string> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "/login";
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.client_reference_id !== user.id || !session.metadata?.repo) return "/dashboard";
  const admin = createAdminClient();
  await grantFromSession(admin, session);
  const repo = session.metadata.repo;
  const { data: installations } = await supabase.from("github_installations").select("id").is("suspended_at", null);
  for (const i of installations ?? []) {
    const repos = await listInstallationRepos(i.id as number).catch(() => []);
    if (repos.some((r) => r.full_name === repo) && (await canScan(admin, user, repo))) {
      const scanId = await queueScan(admin, { userId: user.id, installationId: i.id as number, repo });
      if (scanId) return `/dashboard/scans/${scanId}`;
    }
  }
  return "/dashboard";
}
