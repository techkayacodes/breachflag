import { createClient } from "@supabase/supabase-js";
const db = createClient("https://x.supabase.co", process.env.SUPABASE_KEY!);
export async function GET() {
  const { data } = await db.from("notes").select("*");
  return Response.json(data);
}
