import { NextResponse, type NextRequest } from "next/server";
import { verifyWebhookSignature } from "@/lib/github/app";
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

  // "push" events will queue a re-scan once monitoring is built.
  return NextResponse.json({ ok: true });
}
