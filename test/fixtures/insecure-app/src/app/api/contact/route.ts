import { Resend } from "resend";
const resend = new Resend(process.env.RESEND_API_KEY);
export async function POST(req: Request) {
  const body = await req.json();
  console.log("contact form", body);
  await resend.emails.send({ from: "hi@app.com", to: body.email, subject: "Thanks", html: `<p>${body.message}</p>` });
  return Response.json({ ok: true });
}
