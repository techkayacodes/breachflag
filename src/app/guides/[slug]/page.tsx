import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { H2, LegalPage } from "@/components/legal-page";
import { ScanCta } from "@/components/scan-cta";
import { catalogItem } from "@/lib/catalog";
import { checkPath, guideForCheck } from "@/lib/check-guides";
import { TOPIC_GUIDES, topicBySlug } from "@/lib/topic-guides";

export function generateStaticParams() {
  return TOPIC_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const topic = topicBySlug((await params).slug);
  if (!topic) return {};
  return {
    title: `${topic.title} | BreachFlag`,
    description: topic.description,
    alternates: { canonical: `https://breachflag.com/guides/${topic.slug}` },
  };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const topic = topicBySlug((await params).slug);
  if (!topic) notFound();

  return (
    <LegalPage title={topic.title} dated={false} wide>
      {topic.intro.map((p) => (
        <p key={p} className="max-w-3xl">{p}</p>
      ))}
      {topic.sections.map((s) => (
        <section key={s.heading}>
          <H2>{s.heading}</H2>
          <p className="mt-2 max-w-3xl">{s.body}</p>
          <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {s.checks.map((id) => {
              const item = catalogItem(id);
              if (!item) return null;
              const guide = guideForCheck(id);
              return (
                <li key={id} className="rounded-lg glass px-4 py-3">
                  <Link href={checkPath(id)} className="font-medium text-zinc-100 underline-offset-4 hover:underline">
                    {guide?.title ?? item.check}
                  </Link>
                  {guide ? <p className="mt-1 text-sm text-zinc-400">{guide.description}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <ScanCta />
      <p className="text-xs text-zinc-500">
        BreachFlag is independent and not affiliated with the tools named here. It runs automated checks and is not
        legal advice.
      </p>
    </LegalPage>
  );
}
