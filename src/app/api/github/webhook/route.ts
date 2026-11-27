import { NextResponse, type NextRequest } from "next/server";
import { verifyWebhookSignature } from "@/lib/github/app";
import { activeEntitlement } from "@/lib/billing";
import { queueScan } from "@/lib/scans";
import { createAdminClient } from "@/lib/supabase/admin";

type InstallationEvent = {
  action: string;
  installation: { id: number; suspended_at?: string | null };
};

// GitHub calls this when code is pushed or an installation changes.
// Every request is checked against the webhook secret before we read it.
export async function POST(request: NextRequest) {
  const body = await request.text();
  if (!verifyWebhookSignature(body, request.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  const event = request.headers.get("x-github-event");
  const payload = JSON.parse(body);

  if (event === "installation") {
    const { action, installation } = payload as InstallationEvent;
    const admin = createAdminClient();
    if (action === "deleted") {
      await admin.from("github_installations").delete().eq("id", installation.id);
    } else if (action === "suspend" || action === "unsuspend") {
      await admin
        .from("github_installations")
        .update({ suspended_at: action === "suspend" ? new Date().toISOString() : null })
        .eq("id", installation.id);
    }
  }

  // Monitoring: a push to the default branch of an app on the monthly plan
  // queues a fresh scan.
  if (event === "push") {
    const push = payload as {
      ref?: string;
      deleted?: boolean;
      repository?: { full_name?: string; default_branch?: string };
      installation?: { id?: number };
    };
    const repo = push.repository?.full_name;
    const installationId = push.installation?.id;
    if (repo && installationId && !push.deleted && push.ref === `refs/heads/${push.repository?.default_branch}`) {
      const admin = createAdminClient();
      const { data: owner } = await admin
        .from("github_installations")
        .select("user_id, suspended_at")
        .eq("id", installationId)
        .maybeSingle();
      if (owner && !owner.suspended_at) {
        const plan = await activeEntitlement(admin, owner.user_id as string, repo);
        if (plan?.plan === "monthly") {
          await queueScan(admin, { userId: owner.user_id as string, installationId, repo, trigger: "push" });
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
