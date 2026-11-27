import Link from "next/link";
import { Suspense } from "react";
import { CONTAINER } from "@/components/container";
import { ReadOnlyNote } from "@/components/read-only-note";
import { githubLogin } from "@/lib/github/identity";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import { DashboardNav } from "./nav";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <header className="border-b border-zinc-800">
        <div className={`${CONTAINER} flex items-center justify-between gap-4 py-4`}>
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2 font-semibold tracking-tight">
              <svg aria-hidden="true" viewBox="0 0 20 24" width="14" height="18">
                <rect x="2" y="1" width="2" height="22" rx="1" className="fill-zinc-100" />
                <path d="M4 2h14l-4 5 4 5H4z" fill="#dc2626" />
              </svg>
              BreachFlag
            </Link>
            <Suspense fallback={null}>
              <DashboardNav />
            </Suspense>
          </div>
          <Suspense fallback={null}>
            <Account />
          </Suspense>
        </div>
      </header>
      <main className={`${CONTAINER} flex-1 py-10 sm:py-12`}>
        {children}
        <ReadOnlyNote className="mt-16 border-t border-zinc-900 pt-6" />
      </main>
    </>
  );
}

async function Account() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return (
    <div className="flex items-center gap-3">
      <span className="hidden text-sm text-zinc-500 sm:inline">{githubLogin(user) ?? user.email}</span>
      <form action={signOut}>
        <button
          type="submit"
          className="whitespace-nowrap rounded-lg border border-zinc-800 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
