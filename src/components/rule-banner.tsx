import Link from "next/link";
import { formatDay, publicRuleChanges } from "@/lib/regulations/load";

// A thin, static banner with the single most relevant rule change: one taking
// effect in the next 30 days, otherwise one published in the last 14 days.
// Nothing recent: a line saying we watch for new rules every day. No motion,
// so nothing needs pausing.
export async function RuleBanner() {
  const { banner } = await publicRuleChanges();
  if (!banner) {
    return (
      <div className="border-b border-zinc-900 bg-zinc-950">
        <Link
          href="/rule-changes"
          className="mx-auto flex max-w-[90rem] items-center justify-center gap-2 px-4 py-2 text-center text-xs text-zinc-300 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 sm:text-sm"
        >
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-600" />
          <span className="min-w-0 truncate">
            <span className="font-semibold text-white">Rule changes:</span> we check for new privacy, AI and app store rules every day
          </span>
          <span className="shrink-0 underline decoration-red-600 underline-offset-4">See the latest</span>
        </Link>
      </div>
    );
  }
  const { kind, item } = banner;
  return (
    <div className="border-b border-zinc-900 bg-zinc-950">
      <Link
        href={`/rule-changes#${item.slug}`}
        className="mx-auto flex max-w-[90rem] items-center justify-center gap-2 px-4 py-2 text-center text-xs text-zinc-300 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 sm:text-sm"
      >
        <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-red-600" />
        <span className="min-w-0 truncate">
          <span className="font-semibold text-white">{kind === "upcoming" ? "Coming up:" : "New rule change:"}</span> {item.title}
          <span className="text-zinc-500">
            {" "}
            · {kind === "upcoming" && item.effective_on ? `takes effect ${formatDay(item.effective_on)}` : formatDay(item.published_on)}
          </span>
        </span>
        <span className="shrink-0 underline decoration-red-600 underline-offset-4">See what changed</span>
      </Link>
    </div>
  );
}
