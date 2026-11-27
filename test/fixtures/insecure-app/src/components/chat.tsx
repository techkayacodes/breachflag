"use client";
export function Chat({ message, isPro }: { message: string; isPro: boolean }) {
  const go = () => supabase.auth.signUp({ email: "a", password: "b" });
  if (isPro === true) return <div dangerouslySetInnerHTML={{ __html: message }} />;
  return <button onClick={go}>Sign up</button>;
}
