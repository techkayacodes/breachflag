import { createClient } from "@supabase/supabase-js";
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
export default function Page() {
  async function join(email: string) {
    await supabase.auth.signUp({ email, password: "x", options: { data: { terms_version: "2026-11" } } });
  }
  return (
    <main>
      <img src="/hero.png" alt="Team at work" />
      <label><input type="checkbox" name="newsletter" /> Send me marketing emails</label>
      <p>By creating an account you agree to our <a href="/terms">Terms</a>.</p>
    </main>
  );
}
