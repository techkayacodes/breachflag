import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { grantFromSession, stripe, syncSubscription } from "@/lib/billing";
import { createAdminClient } from "@/lib/supabase/admin";

// Stripe tells us about payments here. Every event's signature is checked
// against the webhook secret before anything is read.
export async function POST(request: NextRequest) {
  // Live events, plus test-mode events from the owner's customer view when
  // STRIPE_TEST_WEBHOOK_SECRET is set. Test purchases are stored as livemode false.
  const secrets = [process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_TEST_WEBHOOK_SECRET].filter((x): x is string => Boolean(x));
  const signature = request.headers.get("stripe-signature");
  if (!secrets.length || !signature) return NextResponse.json({ error: "not configured" }, { status: 400 });

  const body = await request.text();
  let event: Stripe.Event | null = null;
  for (const secret of secrets) {
    try {
      event = stripe().webhooks.constructEvent(body, signature, secret);
      break;
    } catch {
      // Try the next secret.
    }
  }
  if (!event) return NextResponse.json({ error: "invalid signature" }, { status: 400 });

  const admin = createAdminClient();
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await grantFromSession(admin, event.data.object);
      break;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(admin, event.data.object);
      break;
  }
  return NextResponse.json({ received: true });
}
