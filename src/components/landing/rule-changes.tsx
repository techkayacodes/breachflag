import { CONTAINER } from "@/components/container";
import { RULE_NOTE, RuleChange } from "@/components/rule-change";
import Link from "next/link";
import { publicRuleChanges } from "@/lib/regulations/load";

// The three newest rule changes. When a new one is published, the oldest
// drops off. Always shown: with nothing published yet, it says we're watching.
export async function RecentRuleChanges() {
  const items = (await publicRuleChanges()).all.slice(0, 3);
  return (
    <section>
      <div className={`${CONTAINER} py-20 sm:py-28`}>
        <h2 className="max-w-2xl text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">Recent rule changes</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
          The latest law, regulator and app store changes for people building software. Monitoring
          tells you which ones affect your software.
        </p>
        {items.length ? (
          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {items.map((item) => (
              <RuleChange key={item.slug} item={item} />
            ))}
          </div>
        ) : (
          <div className="glass mt-12 rounded-2xl p-6 sm:p-8">
            <p className="flex items-center gap-2 font-semibold">
              <span aria-hidden="true" className="h-1.5 w-1.5 animate-pulse rounded-full bg-red-600" />
              No new changes right now
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-zinc-400">
              We check regulators, governments and the app stores every day. New changes show up here as soon
              as they&rsquo;re confirmed by two independent sources.
            </p>
          </div>
        )}
        <p className="mt-8">
          <Link
            href="/rule-changes"
            className="text-base font-medium underline decoration-red-600 decoration-2 underline-offset-[6px] hover:decoration-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            See all rule changes, including what&rsquo;s coming up
          </Link>
        </p>
        <p className="mt-4 text-sm text-zinc-500">{RULE_NOTE}</p>
      </div>
    </section>
  );
}
