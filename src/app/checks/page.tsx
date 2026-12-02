import type { Metadata } from "next";
import { H2, LegalPage } from "@/components/legal-page";
import { AREAS } from "@/lib/areas";
import { CATALOG, PILLARS } from "@/lib/catalog";
import { checkPath } from "@/lib/check-guides";
import Link from "next/link";
import { ScanCta } from "@/components/scan-cta";

export const metadata: Metadata = {
  title: "Every check we run | BreachFlag",
  description: "The full list of compliance and security checks BreachFlag runs on apps built with AI.",
};

const SEVERITY = { high: "High", med: "Medium", low: "Low" } as const;

export default function ChecksPage() {
  return (
    <LegalPage title={`Every check we run (${CATALOG.length})`} wide>
      <p className="max-w-3xl">
        Every scan runs each check that applies to your app, and gives each one a
        result: issue found, no evidence found, no issue found, or doesn&apos;t
        apply, with the reason. BreachFlag only ever reads your code and visits
        your live site. It never changes anything.
      </p>
      <p className="max-w-3xl">
        Jump to{" "}
        {PILLARS.map((p, i) => (
          <span key={p.id}>
            {i > 0 && " or "}
            <a href={`#${p.id}`} className="underline underline-offset-4">
              {p.name} ({p.count})
            </a>
          </span>
        ))}
        . New to this? Start with the{" "}
        <Link href="/guides" className="underline underline-offset-4">
          guides
        </Link>
        .
      </p>
      <div className="grid gap-x-12 gap-y-4 lg:grid-cols-2">
      {PILLARS.map((pillar) => (
        <section key={pillar.id} id={pillar.id} className="min-w-0 scroll-mt-8">
          <H2>
            {pillar.name}: {pillar.count} checks
          </H2>
          <p>{pillar.blurb}</p>
          {AREAS.filter((a) => a.pillar === pillar.id).map((area) => {
            const items = CATALOG.filter((c) => c.id.startsWith(`${area.prefix}-`));
            if (!items.length) return null;
            return (
              <details key={area.prefix} className="mt-4 rounded-lg glass">
                <summary className="flex cursor-pointer items-baseline justify-between gap-4 px-4 py-3 font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
                  {area.name}
                  <span className="text-sm font-normal text-zinc-500">{items.length}</span>
                </summary>
                <ul className="space-y-3 px-4 pb-4">
                  {items.map((c) => (
                    <li key={c.id} className="text-sm">
                      <Link href={checkPath(c.id)} className="text-zinc-200 underline-offset-4 hover:underline">
                        {c.check}
                      </Link>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        {SEVERITY[c.severity]}. {c.rule}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </section>
      ))}
      </div>
      <ScanCta />
    </LegalPage>
  );
}
