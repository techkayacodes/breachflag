import Link from "next/link";
import { BUSINESS } from "@/lib/business";
import { CONTAINER } from "./container";

export function SiteFooter() {
  return (
    <footer className="border-t border-zinc-200 py-8 text-sm text-zinc-500 dark:border-zinc-800">
      <div className={`${CONTAINER} flex flex-col gap-3`}>
        <nav aria-label="Legal" className="flex gap-4">
          <Link href="/privacy" className="underline-offset-4 hover:underline">
            Privacy
          </Link>
          <Link href="/terms" className="underline-offset-4 hover:underline">
            Terms
          </Link>
        </nav>
        <p className="max-w-3xl">
          {BUSINESS.tradingName} is a trading name of {BUSINESS.owner},{" "}
          {BUSINESS.status}. {BUSINESS.address}. ICO registration{" "}
          {BUSINESS.icoNumber}.
        </p>
        <p>BreachFlag runs automated checks. It is not legal advice.</p>
      </div>
    </footer>
  );
}
