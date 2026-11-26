import { GoogleSignin } from "@react-native-google-signin/google-signin";
import OpenAI from "openai";
import Purchases from "react-native-purchases";
export default function Screen() {
  GoogleSignin.configure();
  const ai = new OpenAI();
  async function join() { await supabase.auth.signUp({ email: "a", password: "b" }); }
  return null;
}
declare const supabase: { auth: { signUp(x: unknown): Promise<void> } };
