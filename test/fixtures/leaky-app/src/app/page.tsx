import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";

const stripeKey = "sk_live_FAKEFAKEFAKEFAKEFAKEFAKE";
const adminKey = process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient("https://x.supabase.co", adminKey!);

export default function Page({ bio }: { bio: string }) {
  async function join(email: string) {
    await supabase.auth.signUp({ email, password: "x" });
  }
  return (
    <main>
      <img src="/hero.png" />
      <div dangerouslySetInnerHTML={{ __html: bio }} />
      <label><input type="checkbox" name="newsletter" defaultChecked /> Send me marketing emails</label>
    </main>
  );
}
