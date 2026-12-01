import Link from "next/link";
import { Suspense } from "react";
import { CONTAINER } from "@/components/container";
import { GitHubStar } from "@/components/github-star";
import { LogoMark } from "@/components/logo";
import { RuleBanner } from "@/components/rule-banner";

// The header on every public page: the rule change banner, then the logo,
// the info pages, the GitHub star and Sign in. On phones the info pages sit
// in a Menu dropdown (no JavaScript needed).
export const NAV_LINKS = [
  { href: "/checks", label: "Checks" },
  { href: "/rule-changes", label: "Rule changes" },
  { href: "/guides", label: "Guides" },
  { href: "/sample-report", label: "Sample report" },
  { href: "/#pricing", label: "Pricing" },
];

const LINK = "rounded-lg px-3 py-1.5 text-sm text-zinc-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600";

export function SiteNav() {
  return (
    <header>
      <Suspense fallback={null}>
        <RuleBanner />
      </Suspense>
      <nav className={`${CONTAINER} flex items-center justify-between gap-3 pt-6`} aria-label="Main">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <LogoMark height={16} />
          BreachFlag
        </Link>
        <div className="flex items-center gap-1">
          <div className="hidden items-center gap-1 lg:flex">
            {NAV_LINKS.map((l) => (
              <Link key={l.href} href={l.href} className={LINK}>
                {l.label}
              </Link>
            ))}
          </div>
          <GitHubStar />
          <details className="relative lg:hidden">
            <summary className={`${LINK} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>Menu</summary>
            <ul className="absolute right-0 top-full z-50 mt-2 w-48 rounded-lg border border-zinc-800 bg-black p-1 shadow-xl">
              {NAV_LINKS.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="block rounded-md px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-900 hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </details>
          <Link href="/login" className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button">
            Sign in
          </Link>
        </div>
      </nav>
    </header>
  );
}
