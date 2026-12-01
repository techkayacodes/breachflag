import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/logo";
import { CONTAINER } from "@/components/container";

export const metadata: Metadata = { title: "Page not found | BreachFlag", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="flex flex-1 font-sans">
      <div className={`${CONTAINER} py-16 sm:py-24`}>
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <LogoMark height={16} />
          BreachFlag
        </Link>
        <p className="mt-16 text-sm font-medium text-red-500">404</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">We couldn&rsquo;t find that page</h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-zinc-400">
          The link may be old or mistyped. Here are some places to start instead.
        </p>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/"
            className="rounded-lg bg-white px-5 py-3 text-base font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            Go to the homepage
          </Link>
          <Link href="/checks" className="rounded-lg px-5 py-3 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button">
            See every check
          </Link>
          <Link href="/dashboard" className="rounded-lg px-5 py-3 text-base focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button">
            Your apps
          </Link>
        </div>
      </div>
    </main>
  );
}
