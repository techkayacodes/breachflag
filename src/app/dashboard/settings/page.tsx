import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { githubLogin } from "@/lib/github/identity";
import { createClient } from "@/lib/supabase/server";
import { deleteAccount } from "../actions";

export const metadata: Metadata = { title: "Settings | BreachFlag" };

type SettingsSearchParams = Promise<{ error?: string }>;

const ERRORS: Record<string, string> = {
  confirm: "Type delete in the box to confirm.",
  delete: "We couldn't delete your account just now. Please try again, or email us and we'll do it for you.",
};

export default function SettingsPage({ searchParams }: { searchParams: SettingsSearchParams }) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading settings…</p>}>
      <Settings searchParams={searchParams} />
    </Suspense>
  );
}

async function Settings({ searchParams }: { searchParams: SettingsSearchParams }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await searchParams;

  const { data: installations } = await supabase
    .from("github_installations")
    .select("id, account_login, suspended_at")
    .order("created_at");

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>

      <section className="mt-10 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Account</h2>
        <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
          <dt className="text-zinc-500">GitHub user</dt>
          <dd>{githubLogin(user) ?? "Unknown"}</dd>
          <dt className="text-zinc-500">Email</dt>
          <dd className="break-all">{user.email ?? "None shared"}</dd>
        </dl>
      </section>

      <section className="mt-10 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">GitHub connection</h2>
        {installations && installations.length > 0 ? (
          <ul className="mt-3 space-y-3">
            {installations.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <span>
                  {i.account_login}
                  {i.suspended_at ? <span className="ml-2 text-red-400">Suspended</span> : null}
                </span>
                <a
                  href={`https://github.com/settings/installations/${i.id}`}
                  className="text-zinc-300 underline decoration-red-600 underline-offset-4 hover:text-white"
                >
                  Manage repositories or disconnect on GitHub
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-zinc-400">
            Not connected.{" "}
            <a href="/dashboard/connect" className="text-zinc-200 underline decoration-red-600 underline-offset-4">
              Connect GitHub
            </a>
          </p>
        )}
      </section>

      <section className="mt-10 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Delete account</h2>
        <p className="mt-2 text-sm text-zinc-400">
          This removes BreachFlag from your GitHub account and permanently
          deletes your account, connections, scans and reports. It can&apos;t be undone.
        </p>
        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-950 p-3 text-sm text-red-100">
            {ERRORS[error] ?? ERRORS.delete}
          </p>
        )}
        <form action={deleteAccount} className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="confirm" className="block text-sm text-zinc-400">
              Type <span className="font-semibold text-white">delete</span> to confirm
            </label>
            <input
              id="confirm"
              name="confirm"
              autoComplete="off"
              className="mt-1 w-48 rounded-lg border border-zinc-700 bg-transparent px-3 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            Delete my account
          </button>
        </form>
      </section>
    </div>
  );
}
