"use client";
import { createClient } from "@supabase/supabase-js";
import { PaymentElement } from "@stripe/react-stripe-js";
const supabase = createClient("https://x.supabase.co", "pk");
export function Profile({ email }: { email: string }) {
  async function load() {
    const { data } = await supabase.from("profiles").select("*");
    console.log("debug", data, password);
    fetch(`/api/lookup?email=${email}`);
    localStorage.setItem("visitor_id", crypto.randomUUID());
    await supabase.auth.signUp({ email, password: "x" });
  }
  const password = "";
  return (
    <form>
      <input type="email" placeholder="Email" />
      <label><input type="checkbox" defaultChecked /> I agree to share my data with partners</label>
      <button onClick={load}><svg width="10" height="10"></svg></button>
      <a href="/help">click here</a>
      <p>Only 3 left in stock!</p>
      <iframe src="https://www.youtube.com/embed/abc" />
      <iframe src="https://open.spotify.com/embed/track/abc" />
      <iframe src="https://w.soundcloud.com/player/?url=https%3A//api.soundcloud.com/tracks/1" />
      <script src="https://www.tiktok.com/embed.js"></script>
      <iframe src="https://www.loom.com/embed/abc" />
      <iframe src="https://www.figma.com/embed?embed_host=share&url=https://www.figma.com/file/abc" />
      <iframe src="https://codepen.io/team/embed/abc" />
      <script src="https://widget.intercom.io/widget/abc"></script>
      <script src="https://wchat.freshchat.com/js/widget.js"></script>
      <script src="https://static.olark.com/jsclient/loader.js"></script>
      <script src="https://config.gorgias.chat/gorgias-chat-bundle.js"></script>
      <script src="https://beacon-v2.helpscout.net"></script>
      <PaymentElement />
      <button type="submit">Continue</button>
    </form>
  );
}
