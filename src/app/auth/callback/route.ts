import { NextResponse, type NextRequest } from "next/server";
import { BUSINESS } from "@/lib/business";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// GitHub sign-in lands here with a one-time code.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await recordTermsAgreement(data.user).catch(() => undefined);
      return NextResponse.redirect(`${origin}/dashboard/start`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=link`);
}

// Signing in means agreeing to the terms (the sign-in buttons say so). Record
// the date and version on the account, where only the server can write. A new
// version is recorded the next time they sign in after the terms change.
async function recordTermsAgreement(user: { id: string; app_metadata?: Record<string, unknown> } | null) {
  if (!user || user.app_metadata?.terms_version === BUSINESS.termsVersion) return;
  await createAdminClient().auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, terms_version: BUSINESS.termsVersion, terms_agreed_at: new Date().toISOString() },
  });
}
