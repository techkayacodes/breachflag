import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Toast, type ToastMessages } from "@/components/toast";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { removeConnection, saveConnection } from "./actions";

export const metadata: Metadata = { title: "Read-only connections | BreachFlag" };

type Params = Promise<{ repo?: string; done?: string }>;

const MESSAGES: ToastMessages = {
  "added-supabase": { text: "Supabase connected. It's checked on your next scan." },
  "added-stripe": { text: "Stripe connected. It's checked on your next scan." },
  removed: { text: "Connection removed and its key deleted." },
  "supabase-full": { text: "That's a full-access Supabase token. Create a scoped token with Read permissions only (it starts sbp_fc).", bad: true },
  "supabase-bad": { text: "Check the project ref (20 lowercase letters, from your project URL) and the token (starts sbp_fc).", bad: true },
  "stripe-full": { text: "That's a secret key with full access. Create a restricted key set to Read instead (it starts rk_).", bad: true },
  "stripe-bad": { text: "That doesn't look like a Stripe restricted key. It should start rk_live_ or rk_test_.", bad: true },
  "not-configured": { text: "Connections aren't switched on for BreachFlag yet.", bad: true },
  error: { text: "Something went wrong. Please try again.", bad: true },
};

const INPUT = "mt-1 w-full rounded-lg border border-zinc-700 bg-black px-3 py-1.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600";
const BUTTON = "rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-zinc-900 hover:bg-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

export default function ConnectionsPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
      <Connections searchParams={searchParams} />
    </Suspense>
  );
}

async function Connections({ searchParams }: { searchParams: Params }) {
  const { repo } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!repo) redirect("/dashboard");
  const { data: rows } = await createAdminClient()
    .from("provider_connections")
    .select("provider, meta, last_checked_at, last_error")
    .eq("user_id", user.id)
    .eq("repo", repo);
  const conn = (p: string) => (rows as ConnRow[] | null)?.find((r) => r.provider === p);
  const name = repo.split("/")[1] ?? repo;

  return (
    <div>
      <Link href="/dashboard" className="text-sm text-zinc-400 hover:text-white">
        Back to your apps
      </Link>
      <h1 className="mt-6 text-2xl font-semibold tracking-tight">Read-only connections for {name}</h1>
      <p className="mt-2 max-w-3xl text-zinc-400">
        Optional. Some settings live in the services your app runs on, not in the code: spending limits, backups,
        leaked-password protection, tax. Connecting them turns &quot;No evidence found&quot; into real answers.
      </p>
      <p className="mt-3 max-w-3xl text-sm text-zinc-400">
        We only accept keys that can&apos;t change anything, encrypt them before storing them, never show them again,
        and only ever read. Remove a connection here, or delete the key in the service, at any time.
      </p>
      <Toast param="done" messages={MESSAGES} />

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-2">
      <section className="min-w-0 rounded-xl p-5 glass">
        <h2 className="font-semibold">Supabase</h2>
        <p className="mt-1 text-sm text-zinc-400">Checks security advisors, sign-up and password settings, network and SSL rules, and backups.</p>
        <Status repo={repo} p="supabase" c={conn("supabase")} />
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-zinc-300">
          <li>In Supabase, open Account, then Access Tokens, then Generate new token.</li>
          <li>Limit it to this app&apos;s project, and give Read (never Write) on: Advisors, Auth Config, Database, Project Settings.</li>
          <li>Copy the token (it starts sbp_fc) and your project ref (the letters before .supabase.co in your project URL).</li>
        </ol>
        <form action={saveConnection} className="mt-4 grid gap-3">
          <input type="hidden" name="repo" value={repo} />
          <input type="hidden" name="provider" value="supabase" />
          <label className="text-sm text-zinc-400">
            Project ref
            <input name="ref" required autoComplete="off" placeholder="abcdefghijklmnopqrst" className={INPUT} />
          </label>
          <label className="text-sm text-zinc-400">
            Read-only access token
            <input name="token" type="password" required autoComplete="off" placeholder="sbp_fc…" className={INPUT} />
          </label>
          <div>
            <SubmitButton pending="Connecting…" className={BUTTON}>
              {conn("supabase") ? "Replace Supabase key" : "Connect Supabase"}
            </SubmitButton>
          </div>
        </form>
      </section>

      <section className="min-w-0 rounded-xl p-5 glass">
        <h2 className="font-semibold">Stripe</h2>
        <p className="mt-1 text-sm text-zinc-400">Checks Stripe Tax, cancellation in the customer portal, webhook events and your support details.</p>
        <Status repo={repo} p="stripe" c={conn("stripe")} />
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-zinc-300">
          <li>In Stripe, open Developers, then API keys, then Create restricted key.</li>
          <li>Name it BreachFlag and set every permission to Read (or None). Nothing to Write.</li>
          <li>Copy the key (it starts rk_live_ or rk_test_).</li>
        </ol>
        <form action={saveConnection} className="mt-4 grid gap-3">
          <input type="hidden" name="repo" value={repo} />
          <input type="hidden" name="provider" value="stripe" />
          <label className="text-sm text-zinc-400">
            Restricted key
            <input name="key" type="password" required autoComplete="off" placeholder="rk_live_…" className={INPUT} />
          </label>
          <div>
            <SubmitButton pending="Connecting…" className={BUTTON}>
              {conn("stripe") ? "Replace Stripe key" : "Connect Stripe"}
            </SubmitButton>
          </div>
        </form>
      </section>
      </div>

      <p className="mt-6 max-w-3xl text-sm text-zinc-500">
        Vercel and OpenAI aren&apos;t here yet: neither offers a key that can read these settings without also being able
        to change things, and we only use read-only access.
      </p>
    </div>
  );
}

type ConnRow = { provider: string; meta: unknown; last_checked_at: string | null; last_error: string | null };

function Status({ repo, p, c }: { repo: string; p: string; c?: ConnRow }) {
  if (!c) return null;
  const ref = (c.meta as { ref?: string } | null)?.ref;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-zinc-900 px-3 py-2 text-sm">
      <span>
        <span aria-hidden="true" className={c.last_error ? "text-red-400" : "text-green-400"}>
          {c.last_error ? "✕ " : "✓ "}
        </span>
        Connected{ref ? ` to ${ref}` : ""}.{" "}
        <span className={c.last_error ? "text-red-400" : "text-zinc-400"}>
          {c.last_error ?? (c.last_checked_at ? `Last checked ${new Date(c.last_checked_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}` : "Checked on your next scan")}
        </span>
      </span>
      <form action={removeConnection}>
        <input type="hidden" name="repo" value={repo} />
        <input type="hidden" name="provider" value={p} />
        <SubmitButton pending="Removing…" className="text-zinc-300 underline underline-offset-4 hover:text-white">
          Remove
        </SubmitButton>
      </form>
    </div>
  );
}
