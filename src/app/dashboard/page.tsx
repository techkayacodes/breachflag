import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";

export const metadata: Metadata = { title: "Dashboard | BreachFlag" };

type ScanRow = {
  id: string;
  target: string;
  target_type: string;
  status: string;
  created_at: string;
};

export default function DashboardPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading your dashboard…</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

async function DashboardContent() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: scans, error } = await supabase
    .from("scans")
    .select("id, target, target_type, status, created_at")
    .order("created_at", { ascending: false })
    .returns<ScanRow[]>();

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold tracking-tight">BreachFlag</p>
          <p className="text-sm text-zinc-500">{user.email}</p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-zinc-700 dark:hover:bg-zinc-900"
          >
            Sign out
          </button>
        </form>
      </header>

      <h1 className="mt-10 text-2xl font-semibold tracking-tight">Your scans</h1>

      {error ? (
        <p role="alert" className="mt-4 text-sm text-red-700 dark:text-red-400">
          We couldn&apos;t load your scans. If this is a new setup, the database
          tables may not exist yet.
        </p>
      ) : scans && scans.length > 0 ? (
        <ul className="mt-6 divide-y divide-zinc-200 dark:divide-zinc-800">
          {scans.map((scan) => (
            <li key={scan.id} className="flex items-center justify-between py-3">
              <span className="truncate">{scan.target}</span>
              <span className="text-sm text-zinc-500">{scan.status}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-zinc-600 dark:text-zinc-400">
          No scans yet. Scanning arrives in the next update.
        </p>
      )}
    </>
  );
}
