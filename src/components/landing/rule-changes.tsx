import { CONTAINER } from "@/components/container";
import { RULE_NOTE, RuleChange } from "@/components/rule-change";
import { latestRuleChanges } from "@/lib/regulations/load";

// The three newest rule changes. Hidden until there's at least one.
export async function RecentRuleChanges() {
  const items = await latestRuleChanges(3);
  if (!items.length) return null;
  return (
    <section>
      <div className={`${CONTAINER} py-20 sm:py-28`}>
        <h2 className="max-w-2xl text-3xl leading-tight font-semibold tracking-tight sm:text-4xl">Recent rule changes</h2>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
          The latest law, regulator and app store changes for people building software. Monitoring
          tells you which ones affect your software.
        </p>
        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          {items.map((item) => (
            <RuleChange key={item.slug} item={item} />
          ))}
        </div>
        <p className="mt-6 text-sm text-zinc-500">{RULE_NOTE}</p>
      </div>
    </section>
  );
}
