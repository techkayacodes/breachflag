import { createClient } from "@/lib/supabase/server";
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const body = await req.json();
  await supabase.from("notes").insert(body);
  return Response.json({ ok: true, user: user?.id });
}
