import { Suspense } from "react";
import { ReadOnlyNote } from "@/components/read-only-note";
import { listApps } from "@/lib/dashboard-data";
import { githubLogin } from "@/lib/github/identity";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import { Sidebar } from "./sidebar";

// Sidebar on the left (a menu on phones), the page on the right.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <Suspense fallback={<div className="hidden w-64 shrink-0 border-r border-zinc-900 lg:block" />}>
        <SidebarData />
      </Suspense>
      <main className="min-w-0 flex-1 px-4 py-8 sm:px-8 sm:py-10 lg:px-12">
        <div className="mx-auto max-w-[90rem]">
          {children}
          <ReadOnlyNote className="mt-16 border-t border-zinc-900 pt-6" />
        </div>
      </main>
    </div>
  );
}

async function SidebarData() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { apps } = user ? await listApps(supabase) : { apps: [] };
  return <Sidebar apps={apps.map((a) => a.repo.full_name)} login={user ? (githubLogin(user) ?? user.email ?? null) : null} signOut={signOut} />;
}
