import Link from "next/link";
import { LogoMark } from "@/components/logo";
import type { ReactNode } from "react";
import { BUSINESS } from "@/lib/business";

export function LegalPage({
  title,
  children,
  dated = true,
}: {
  title: string;
  children: ReactNode;
  /** Show the legal pages' "Last updated" date. Off for guides and reports. */
  dated?: boolean;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold tracking-tight">
        <LogoMark height={12} />
        BreachFlag
      </Link>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">{title}</h1>
      {dated && (
        <p className="mt-2 text-sm text-zinc-500">
          Last updated {BUSINESS.legalUpdated}
        </p>
      )}
      <div className="legal mt-8 flex flex-col gap-4 leading-relaxed text-zinc-700 dark:text-zinc-300">
        {children}
      </div>
    </main>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-6 text-xl font-semibold text-zinc-900 dark:text-zinc-100">
      {children}
    </h2>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="ml-5 list-disc space-y-2">{children}</ul>;
}
