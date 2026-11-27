import Link from "next/link";
import { BUSINESS } from "@/lib/business";
import { CONTAINER } from "./container";

export function SiteFooter() {
  return (
    <footer className="border-t border-zinc-200 py-8 text-sm text-zinc-500 dark:border-zinc-800">
      <div className={`${CONTAINER} flex flex-col gap-3`}>
        <nav aria-label="Legal" className="flex gap-4">
          <Link href="/checks" className="underline-offset-4 hover:underline">
            Every check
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
        <p>BreachFlag runs automated checks. It is not legal advice.</p>
      </div>
    </footer>
  );
}
