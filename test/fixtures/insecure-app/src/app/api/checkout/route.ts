import Stripe from "stripe";
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
export async function POST(req: Request) {
  const body = await req.json();
  const s = await stripe.checkout.sessions.create({ mode: "payment", line_items: [{ price: "price_1", quantity: body.quantity }], success_url: "https://x.com/success" });
  return Response.json({ url: s.url });
}
