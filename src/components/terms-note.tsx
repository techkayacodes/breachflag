import Link from "next/link";

// Shown under every "Sign in with GitHub" button: signing in means agreeing
// to the terms. The agreement is recorded in src/app/auth/callback/route.ts.
export function TermsNote({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-zinc-500 ${className}`}>
      By continuing, you agree to our{" "}
      <Link href="/terms" className="underline underline-offset-2 hover:text-zinc-300">
        Terms
      </Link>{" "}
      and confirm you&apos;ve read our{" "}
      <Link href="/privacy" className="underline underline-offset-2 hover:text-zinc-300">
        Privacy notice
      </Link>
      .
    </p>
  );
}
