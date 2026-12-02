import Link from "next/link";

// The call to action at the end of every check and guide page.
export function ScanCta({ className = "mt-8 max-w-3xl" }: { className?: string }) {
  return (
    <div className={`${className} rounded-xl border border-zinc-800 bg-zinc-950/60 p-5`}>
      <p className="font-medium text-zinc-100">Check your app for this and hundreds more</p>
      <p className="mt-2 text-sm text-zinc-400">
        Run the free check in your app&apos;s folder, or ask your AI coding assistant to &ldquo;run npx breachflag on
        my app and fix everything high&rdquo;:
      </p>
      <code className="mt-3 inline-block rounded bg-black px-2 py-1 text-[13px] text-zinc-100">npx breachflag</code>
      <p className="mt-3 text-sm text-zinc-400">
        Or{" "}
        <Link href="/" className="text-zinc-200 underline underline-offset-4 hover:text-white">
          run the full scan
        </Link>{" "}
        with GitHub to check your Git history and live site too. Read-only, and it never changes your code.
      </p>
    </div>
  );
}
