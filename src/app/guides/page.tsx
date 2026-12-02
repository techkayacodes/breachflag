import type { Metadata } from "next";
import Link from "next/link";
import { ScanCta } from "@/components/scan-cta";
import { H2, LegalPage } from "@/components/legal-page";
import { CHECK_GUIDES } from "@/lib/check-guides";
import { TOPIC_GUIDES } from "@/lib/topic-guides";

export const metadata: Metadata = {
  title: "Guides: security and compliance for AI-built apps | BreachFlag",
  description: "Checklists and fixes for apps built with Lovable, Base44, Cursor and Claude Code: Supabase rules, leaked keys, GDPR and cookie consent.",
  alternates: { canonical: "https://breachflag.com/guides" },
};

export default function GuidesPage() {
  return (
    <LegalPage title="Guides" dated={false} wide>
      <p className="max-w-3xl">Checklists and fixes for the issues that come up most in apps built with AI tools.</p>
      <H2>Checklists</H2>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {TOPIC_GUIDES.map((g) => (
          <li key={g.slug} className="rounded-xl p-5 glass">
            <Link href={`/guides/${g.slug}`} className="font-medium text-zinc-100 underline underline-offset-4">
              {g.title}
            </Link>
            <p className="mt-2 text-sm text-zinc-400">{g.description}</p>
          </li>
        ))}
      </ul>
      <H2>Common issues and how to fix them</H2>
      <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2 xl:grid-cols-3">
        {CHECK_GUIDES.map((g) => (
          <li key={g.slug}>
            <Link href={`/checks/${g.slug}`} className="underline underline-offset-4">
              {g.title}
            </Link>
          </li>
        ))}
      </ul>
      <ScanCta />
    </LegalPage>
  );
}
