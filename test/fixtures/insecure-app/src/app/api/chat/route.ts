import OpenAI from "openai";
const openai = new OpenAI();
export async function POST(req: Request) {
  const { messages, model } = await req.json();
  console.log("chat", process.env.OPENAI_API_KEY);
  const res = await openai.chat.completions.create({ model, messages });
  return Response.json(res);
}
