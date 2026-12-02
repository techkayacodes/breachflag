import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { Toast, type ToastMessages } from "@/components/toast";
import { VERIFY_FILE } from "@/lib/site-verify";
import { createClient } from "@/lib/supabase/server";
import { checkSite, removeSite, saveSite } from "../actions";

export const metadata: Metadata = { title: "Live site | BreachFlag" };

type SiteSearchParams = Promise<{ repo?: string; status?: string }>;

const STATUS: ToastMessages = {
  added: { text: "Saved. Now add the code below to your site to prove it's yours." },
  saved: { text: "Saved." },
  removed: { text: "Live site removed. Scans will only check your code." },
  verified: { text: "Verified. Your live site will be checked on every scan from now on." },
  notfound: { text: "We couldn't find the code on your site yet. Check the file is published (not just saved in your builder) and try again in a minute.", bad: true },
  badurl: { text: "That doesn't look like a website address. Try something like myapp.lovable.app or www.myapp.com.", bad: true },
  unreachable: { text: "We couldn't reach that address. Check it's spelled correctly and the site is published.", bad: true },
  error: { text: "Something went wrong saving that. Please try again.", bad: true },
};

const BUTTON =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

export default function SitePage({ searchParams }: { searchParams: SiteSearchParams }) {
  return (
    <div className="max-w-3xl">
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
  const { repo = "" } = await searchParams;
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

      <Toast param="status" messages={STATUS} />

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
            className="min-w-0 flex-1 glass-inset rounded-lg px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          />
          <SubmitButton pending="Saving…" className={`${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`}>
            Save
          </SubmitButton>
        </div>
      </form>

      {site && !site.verified_at && (
        <div className="mt-10">
          <h2 className="text-sm font-medium">2. Prove the site is yours</h2>
          <p className="mt-2 text-sm text-zinc-400">
            So nobody can scan a site they don&apos;t own, add this code to your
            site and publish it. It doesn&apos;t change anything visitors see.
          </p>

          <div className="mt-5 rounded-xl p-5 glass">
            <p className="font-medium">Built with Lovable, Bolt, Base44 or similar</p>
            <div className="mt-1 flex items-center justify-between gap-3">
              <p className="text-sm text-zinc-400">Paste this into your builder&apos;s chat, then publish:</p>
              <CopyButton text={`Create a file at public/${VERIFY_FILE} containing exactly this one line, with nothing else:\n${site.token}`} label="Copy prompt" />
            </div>
            <pre className="mt-3 overflow-x-auto whitespace-pre-wrap rounded-lg bg-zinc-900 p-3 text-sm text-zinc-200">
              {`Create a file at public/${VERIFY_FILE} containing exactly this one line, with nothing else:\n${site.token}`}
            </pre>
          </div>

          <div className="mt-4 rounded-xl p-5 glass">
            <p className="font-medium">Editing the code yourself</p>
            <p className="mt-1 text-sm text-zinc-400">
              Add <code className="text-zinc-200">public/{VERIFY_FILE}</code> containing the code below, or this tag in your
              homepage&apos;s &lt;head&gt;:
            </p>
            <div className="mt-3 flex items-center gap-2">
              <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-sm text-zinc-200">{site.token}</pre>
              <CopyButton text={site.token} label="Copy code" />
            </div>
            <div className="mt-2 flex items-center gap-2">
              <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-zinc-900 p-3 text-sm text-zinc-200">
                {`<meta name="breachflag-verification" content="${site.token}">`}
              </pre>
              <CopyButton text={`<meta name="breachflag-verification" content="${site.token}">`} label="Copy tag" />
            </div>
          </div>

          <form action={checkSite} className="mt-6">
            <input type="hidden" name="repo" value={repo} />
            <SubmitButton pending="Checking your site…" className={`${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`}>
              I&apos;ve published it, check now
            </SubmitButton>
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
          <SubmitButton pending="Removing…" className="text-sm text-zinc-400 underline underline-offset-4 hover:text-white">
            Remove live site
          </SubmitButton>
        </form>
      )}
    </section>
  );
}
