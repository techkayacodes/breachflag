import Stripe from "stripe";
import { createAdminClient } from "@/lib/admin";
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const body = await req.json();
  const db = createAdminClient();
  const { data: order } = await db.from("orders").select("*").eq("id", params.id).single();
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price_data: { currency: "gbp", unit_amount: body.amount, recurring: { interval: "month" }, product_data: { name: "Pro" } }, quantity: 1 }],
    success_url: "https://deepapp.example/thanks",
  });
  return Response.json({ url: session.url, order });
}
