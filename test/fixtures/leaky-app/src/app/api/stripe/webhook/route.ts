import Stripe from "stripe";
export async function POST(req: Request) {
  const event = (await req.json()) as Stripe.Event;
  if (event.type === "checkout.session.completed") {
    // unlock premium
  }
  return new Response("ok");
}
