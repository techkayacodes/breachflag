import OpenAI from "openai";
import multer from "multer";
import bcrypt from "bcryptjs";
const openai = new OpenAI();
const upload = multer({ dest: "uploads/" });
export async function POST(req: Request) {
  const session = await auth();
  const { prompt } = await req.json();
  const ok = await bcrypt.compare("a", "b");
  const out = await openai.chat.completions.create({ model: "gpt-4o", messages: [{ role: "user", content: prompt }] });
  return Response.json({ out, ok, upload });
}
declare function auth(): Promise<unknown>;
