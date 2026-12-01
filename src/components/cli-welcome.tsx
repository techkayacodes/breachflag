"use client";

// The welcome on the landing page for people who click the personal link at
// the end of the free `npx breachflag` check. It reads their quick check's
// results from the link, says what the full scan adds, and its button signs
// them in and starts the full scan on that repository by itself.
// Everything shown comes from the link, so it's validated and only ever text.
import { useSearchParams } from "next/navigation";
import { scanMyApp } from "@/app/login/actions";
import { TermsNote } from "@/components/terms-note";
import { cleanRepo } from "@/lib/wanted-repo";

const count = (v: string | null, max = 10_000) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};

export function CliWelcome() {
  const params = useSearchParams();
  if (params.get("ref") !== "cli") return null;
  const repo = cleanRepo(params.get("repo"));
  const issues = count(params.get("issues"));
  const high = count(params.get("high"));
  const ran = count(params.get("ran"), 1000);
  const total = count(params.get("total"), 1000);
  const name = repo?.split("/")[1];

  return (
    <div className="mb-8 rounded-xl border border-red-600/40 bg-red-950/20 p-5">
      <p className="text-sm font-medium text-red-400">From your quick check</p>
      <p className="mt-2 text-lg leading-snug text-zinc-100">
        {issues !== null ? (
          <>
            Your free check{name ? <> of <strong>{name}</strong></> : null} found{" "}
            <strong>
              {issues} issue{issues === 1 ? "" : "s"}
              {high ? `, ${high} high` : ""}
            </strong>
            .
          </>
        ) : (
          <>Thanks for trying the free check{name ? <> on <strong>{name}</strong></> : null}.</>
        )}{" "}
        {ran !== null && total !== null && total > ran ? (
          <>It ran {ran} of {total} checks. The other {total - ran} need your live site, your Git history and an AI review.</>
        ) : (
          <>The full scan adds your live site, your Git history and an AI review.</>
        )}
      </p>
      <form action={scanMyApp} className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {repo && <input type="hidden" name="repo" value={repo} />}
        <button
          type="submit"
          className="rounded-lg bg-white px-4 py-2.5 font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          {repo ? `Run the full scan on ${repo}` : "Run the full scan"}
        </button>
        <span className="text-sm text-zinc-400">
          Sign in with GitHub and start Protection, and the full scan begins straight away.{" "}
          <a href="#pricing" className="underline underline-offset-4 hover:text-white">See pricing</a>
        </span>
      </form>
      <TermsNote className="mt-3" />
    </div>
  );
}
