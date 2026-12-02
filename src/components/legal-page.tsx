import { SiteNav } from "@/components/site-nav";
import type { ReactNode } from "react";
import { CONTAINER } from "@/components/container";
import { BUSINESS } from "@/lib/business";

// Layout for the info pages. Everything lines up with the header's left edge.
// - Default: a comfortable reading column (legal text, articles).
// - wide: uses the full page width, for lists and grids.
// - aside: a side column on large screens (sticky), e.g. the scan call to action.
export function LegalPage({
  title,
  children,
  dated = true,
  wide = false,
  aside,
}: {
  title: string;
  children: ReactNode;
  /** Show the legal pages' "Last updated" date. Off for guides and reports. */
  dated?: boolean;
  wide?: boolean;
  aside?: ReactNode;
}) {
  const body = (
    <div className={wide || aside ? "min-w-0" : "min-w-0 max-w-3xl"}>
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      {dated && <p className="mt-2 text-sm text-zinc-500">Last updated {BUSINESS.legalUpdated}</p>}
      <div className="legal mt-8 flex flex-col gap-4 leading-relaxed text-zinc-700 dark:text-zinc-300">{children}</div>
    </div>
  );
  return (
    <>
      <SiteNav />
      <main className={`${CONTAINER} flex-1 py-12`}>
        {aside ? (
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-16">
            {body}
            <aside className="min-w-0 lg:sticky lg:top-8 lg:self-start">{aside}</aside>
          </div>
        ) : (
          body
        )}
      </main>
    </>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 className="mt-6 text-xl font-semibold text-zinc-900 dark:text-zinc-100">{children}</h2>;
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="ml-5 list-disc space-y-2">{children}</ul>;
}
