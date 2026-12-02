import Link from "next/link";
import { BUSINESS } from "@/lib/business";
import { CONTAINER } from "./container";

export function SiteFooter() {
  return (
    <footer className="py-8 text-sm text-zinc-500">
      <div className={`${CONTAINER} flex flex-col gap-3`}>
        <nav aria-label="Site" className="flex flex-wrap gap-x-4 gap-y-2">
          <Link href="/#pricing" className="underline-offset-4 hover:underline">
            Pricing
          </Link>
          <Link href="/sample-report" className="underline-offset-4 hover:underline">
            Sample report
          </Link>
          <Link href="/checks" className="underline-offset-4 hover:underline">
            Every check
          </Link>
          <Link href="/guides" className="underline-offset-4 hover:underline">
            Guides
          </Link>
          <Link href="/rule-changes" className="underline-offset-4 hover:underline">
            Rule changes
          </Link>
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            Privacy
          </Link>
          <Link href="/terms" className="underline-offset-4 hover:underline">
            Terms
          </Link>
          <Link href="/accessibility" className="underline-offset-4 hover:underline">
            Accessibility
          </Link>
        </nav>
        <p className="max-w-3xl">
          {BUSINESS.tradingName} is a trading name of {BUSINESS.owner},{" "}
          {BUSINESS.status}. {BUSINESS.address}.
          {BUSINESS.email ? (
            <>
              {" "}
              <a href={`mailto:${BUSINESS.email}`} className="underline underline-offset-2 hover:text-white">
                {BUSINESS.email}
              </a>
              .
            </>
          ) : null}{" "}
          ICO registration {BUSINESS.icoNumber}.
        </p>
        <p className="max-w-3xl">
          Straight answers, no false comfort: BreachFlag never says your app is &ldquo;compliant&rdquo; or
          &ldquo;secure&rdquo;. It runs automated checks and tells you what it found. It isn&rsquo;t legal advice or a
          penetration test, so for full assurance speak to a solicitor or a security firm.
        </p>
      </div>
    </footer>
  );
}
