import { Resend } from "resend";
const resend = new Resend("re_x");
export async function sendWeekly(to: string) {
  await resend.emails.send({ from: "a@b.com", to, subject: "Our weekly newsletter", html: "<p>New special offer inside</p>" });
}
