import { createClient } from "@supabase/supabase-js";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const { data } = await db.from("profiles").select("*").limit(Number(searchParams.get("limit")));
  return Response.json(data);
}
