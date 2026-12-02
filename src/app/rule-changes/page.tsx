import type { Metadata } from "next";
import { H2, LegalPage } from "@/components/legal-page";
import { RULE_NOTE, RuleChange } from "@/components/rule-change";
import { ScanCta } from "@/components/scan-cta";
import { publicRuleChanges } from "@/lib/regulations/load";

export const metadata: Metadata = {
  title: "Latest and upcoming rule changes | BreachFlag",
  description:
    "Privacy, cookie, AI, accessibility, consumer and app store rule changes for people building software, with what's coming up next.",
};

export default async function RuleChangesPage() {
  const { upcoming, latest } = await publicRuleChanges();
  return (
    <LegalPage title="Rule changes" dated={false} wide>
      <p className="max-w-3xl">
        Law, regulator and app store changes that matter to people building software. We check official
        sources every day and only publish a change once two independent sources confirm it. With
        Monitoring, your dashboard shows which ones affect your software.
      </p>

      <div className="grid gap-x-12 gap-y-4 lg:grid-cols-2">
      <section id="coming-up" className="min-w-0 scroll-mt-8">
        <H2>Coming up</H2>
        {upcoming.length ? (
          <div className="mt-2 grid gap-4">
            {upcoming.map((item) => (
              <div key={item.slug} id={item.slug} className="scroll-mt-8">
                <RuleChange item={item} />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-zinc-400">Nothing scheduled right now. Changes with a start date show up here before they take effect.</p>
        )}
      </section>

      <section id="latest" className="min-w-0 scroll-mt-8">
        <H2>Latest</H2>
        {latest.length ? (
          <div className="mt-2 grid gap-4">
            {latest.map((item) => (
              <div key={item.slug} id={item.slug} className="scroll-mt-8">
                <RuleChange item={item} />
              </div>
            ))}
          </div>
        ) : (
          <p className="text-zinc-400">No new changes right now. We check every day.</p>
        )}
      </section>
      </div>

      <p className="max-w-3xl text-sm text-zinc-500">{RULE_NOTE}</p>
      <ScanCta />
    </LegalPage>
  );
}
