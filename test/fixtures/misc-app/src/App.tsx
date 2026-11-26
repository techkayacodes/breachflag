import Stripe from "stripe";
import ReactPixel from "react-facebook-pixel";
import ReactPlayer from "react-player";
const stripe = new Stripe("x");
export async function pay() { await stripe.charges.create({ amount: 100, currency: "gbp" }); }
const MODEL = "black-forest-labs/FLUX.1-dev";
export default function App() {
  ReactPixel.init("1");
  const { user } = useSession();
  return <main><ReactPlayer url="v.mp4" /><a href="/pricing">Pricing</a> {MODEL} {String(user)}</main>;
}
declare function useSession(): { user: unknown };
