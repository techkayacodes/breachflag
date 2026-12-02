import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { H2, LegalPage, List } from "@/components/legal-page";
import { ScanCta } from "@/components/scan-cta";
import { areaOf } from "@/lib/areas";
import { CATALOG, catalogItem, type CatalogItem } from "@/lib/catalog";
import { checkPath, guideBySlug, guideForCheck, type CheckGuide } from "@/lib/check-guides";

// One page per check. Written-up checks live at their keyword slug and are
// indexed; the rest live at their lowercased ID and stay out of search until
// they get a write-up in check-guides.ts.

const SEVERITY = { high: "High", med: "Medium", low: "Low" } as const;

function resolve(slug: string): { item: CatalogItem; guide?: CheckGuide } | null {
  const guide = guideBySlug(slug);
  if (guide) {
    const item = catalogItem(guide.id);
    return item ? { item, guide } : null;
  }
  const item = catalogItem(slug.toUpperCase());
  // A written-up check answers only at its slug, so there's one address per page.
  if (!item || guideForCheck(item.id)) return null;
  return { item };
}

export function generateStaticParams() {
  return CATALOG.map((c) => ({ slug: checkPath(c.id).slice("/checks/".length) }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const found = resolve((await params).slug);
  if (!found) return {};
  const { item, guide } = found;
  const url = `https://breachflag.com${checkPath(item.id)}`;
  if (guide) {
    return { title: `${guide.title} | BreachFlag`, description: guide.description, alternates: { canonical: url } };
  }
  return {
    title: `${item.id}: ${item.check} | BreachFlag`,
    description: `${item.check}. ${item.rule}.`.slice(0, 160),
    alternates: { canonical: url },
    robots: { index: false, follow: true },
  };
}

export default async function CheckPage({ params }: { params: Promise<{ slug: string }> }) {
  const found = resolve((await params).slug);
  if (!found) notFound(); // ID addresses of written-up checks redirect in next.config.ts
  const { item, guide } = found;

  return (
    <LegalPage
      title={guide?.title ?? item.check}
      dated={false}
      aside={
        <>
          <ScanCta className="" />
          <p className="mt-4 text-xs text-zinc-500">BreachFlag runs automated checks. It is not legal advice.</p>
        </>
      }
    >
      <p className="text-sm text-zinc-500">
        <Link href="/checks" className="underline underline-offset-4">
          Every check
        </Link>{" "}
        · {areaOf(item.id)} · {item.id} · Severity: {SEVERITY[item.severity]} · Rule: {item.rule}
      </p>

      {guide ? (
        <>
          <H2>What it is</H2>
          <p>{guide.what}</p>
          <H2>Why it matters</H2>
          <p>{guide.why}</p>
          <H2>How to fix it</H2>
          <List>
            {guide.fix.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </List>
          <H2>Fix it with your AI coding assistant</H2>
          <p>Paste this into Claude, Cursor, Lovable or Base44:</p>
          <pre className="whitespace-pre-wrap rounded-lg border border-zinc-800 bg-black p-4 text-[13px] text-zinc-100">
            {guide.prompt}
          </pre>
        </>
      ) : (
        <>
          <H2>What BreachFlag looks for</H2>
          <p>{item.check}.</p>
          <p>The rule behind it: {item.rule}.</p>
        </>
      )}

    </LegalPage>
  );
}
