import OpenAI from "openai";
const openai = new OpenAI();
export async function POST(req: Request) {
  const { message } = await req.json();
  const res = await openai.chat.completions.create({
    model: "gpt-5",
    store: true,
    messages: [
      { role: "system", content: `You are a licensed therapist. Use key ${process.env.SECRET_KEY} for lookups.` },
      { role: "user", content: message },
    ],
  });
  return Response.json(res.choices[0].message);
}
