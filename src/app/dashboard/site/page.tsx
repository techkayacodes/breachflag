import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { VERIFY_FILE } from "@/lib/site-verify";
import { createClient } from "@/lib/supabase/server";
import { checkSite, removeSite, saveSite } from "../actions";

export const metadata: Metadata = { title: "Live site | BreachFlag" };

type SiteSearchParams = Promise<{ repo?: string; status?: string }>;

const STATUS: Record<string, { tone: "good" | "bad"; text: string }> = {
  verified: { tone: "good", text: "Verified. Your live site will be checked on every scan from now on." },
  notfound: { tone: "bad", text: "We couldn't find the code on your site yet. Check the file is published (not just saved in your builder) and try again in a minute." },
  badurl: { tone: "bad", text: "That doesn't look like a website address. Try something like myapp.lovable.app or www.myapp.com." },
  unreachable: { tone: "bad", text: "We couldn't reach that address. Check it's spelled correctly and the site is published." },
  error: { tone: "bad", text: "Something went wrong saving that. Please try again." },
};

const BUTTON =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

export default function SitePage({ searchParams }: { searchParams: SiteSearchParams }) {
  return (
    <div className="max-w-2xl">
      <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
        Back to your apps
      </Link>
      <Suspense fallback={<p className="mt-8 text-sm text-zinc-500">Loading…</p>}>
        <SiteSettings searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SiteSettings({ searchParams }: { searchParams: SiteSearchParams }) {
  const { repo = "", status } = await searchParams;
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) redirect("/dashboard");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: site } = await supabase
    .from("sites")
    .select("url, token, verified_at")
    .eq("repo", repo)
    .maybeSingle();
  const message = status ? STATUS[status] : undefined;
  const name = repo.split("/")[1];

  return (
    <section className="mt-8">
      <h1 className="text-3xl font-semibold tracking-tight">Live site for {name}</h1>
      <p className="mt-2 text-zinc-400">
        Checking the published site adds checks your code can&apos;t
        show: which cookies and trackers really load, whether your cookie banner
        works, security settings, whether your database is open to the public,
        and an accessibility audit.
      </p>
      <p className="mt-3 text-sm text-zinc-400">
        We visit your site like a normal visitor. We never log in, submit forms,
        send attack traffic or change anything.
      </p>

      {message && (
        <p
          role={message.tone === "bad" ? "alert" : "status"}
          className={`mt-6 rounded-lg p-3 text-sm ${message.tone === "good" ? "bg-green-950 text-green-100" : "bg-red-950 text-red-100"}`}
        >
          {message.text}
        </p>
      )}

      <form action={saveSite} className="mt-8">
        <input type="hidden" name="repo" value={repo} />
        <label htmlFor="url" className="block text-sm font-medium">
          1. Your live site address
        </label>
        <div className="mt-2 flex flex-wrap gap-3">
          <input
            id="url"
            name="url"
            defaultValue={site?.url ?? ""}
            placeholder="myapp.lovable.app"
            autoComplete="url"
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-transparent px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          />
          <button type="submit" className={`${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`}>
            Save
          </button>
        </div>
      </form>

      {site && !site.verified_at && (
        <div className="mt-10">
          <h2 className="text-sm font-medium">2. Prove the site is yours</h2>
          <p className="mt-2 text-sm text-zinc-400">
            So nobody can scan a site they don&apos;t own, add this code to your
            site and publish it. It doesn&apos;t change anything visitors see.
          </p>

          <div className="mt-5 rounded-xl border border-zinc-800 p-5">
            <p className="font-medium">Built with Lovable, Bolt, Base44 or similar</p>
            <p className="mt-1 text-sm text-zinc-400">Paste this into your builder&apos;s chat, then publish:</p>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg bg-zinc-900 p-3 text-sm text-zinc-200">
              {`Create a file at public/${VERIFY_FILE} containing exactly this one line, with nothing else:\n${site.token}`}
            </pre>
          </div>

          <div className="mt-4 rounded-xl border border-zinc-800 p-5">
            <p className="font-medium">Editing the code yourself</p>
            <p className="mt-1 text-sm text-zinc-400">
              Add <code className="text-zinc-200">public/{VERIFY_FILE}</code> containing the code below, or this tag in your
              homepage&apos;s &lt;head&gt;:
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-sm text-zinc-200">{site.token}</pre>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-sm text-zinc-200">
              {`<meta name="breachflag-verification" content="${site.token}">`}
            </pre>
          </div>

          <form action={checkSite} className="mt-6">
            <input type="hidden" name="repo" value={repo} />
            <button type="submit" className={`${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`}>
              I&apos;ve published it, check now
            </button>
          </form>
        </div>
      )}

      {site?.verified_at && (
        <p className="mt-8 text-sm text-zinc-300">
          <span className="font-semibold text-white">Verified.</span> {site.url} is checked on every scan.
          Keep the verification file on your site, or we&apos;ll stop checking it.
        </p>
      )}

      {site && (
        <form action={removeSite} className="mt-10 border-t border-zinc-800 pt-6">
          <input type="hidden" name="repo" value={repo} />
          <button type="submit" className="text-sm text-zinc-400 underline underline-offset-4 hover:text-white">
            Remove live site
          </button>
        </form>
      )}
    </section>
  );
}
