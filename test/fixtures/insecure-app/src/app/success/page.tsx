"use client";
import { supabase } from "@/lib/supabase";
export default function Success() {
  supabase.from("profiles").update({ plan: "pro" }).eq("user_id", "x");
  return <p>Thanks!</p>;
}
