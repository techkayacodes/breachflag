import { Suspense } from "react";
import { ReadOnlyNote } from "@/components/read-only-note";
import Link from "next/link";
import { billingOn, isFreeAccount } from "@/lib/billing";
import { inCustomerView } from "@/lib/customer-view";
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
          <Suspense fallback={null}>
            <CustomerViewBanner />
          </Suspense>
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
  const test = await inCustomerView(user);
  let monitoring = false;
  if (user) {
    if (!test && (!billingOn() || isFreeAccount(user))) monitoring = true;
    else {
      const { data } = await supabase
        .from("entitlements")
        .select("id")
        .eq("livemode", !test)
        .eq("plan", "monthly")
        .neq("status", "canceled")
        .gt("paid_until", new Date().toISOString())
        .limit(1);
      monitoring = Boolean(data?.length);
    }
  }
  return (
    <Sidebar
      apps={apps.map((a) => a.repo.full_name)}
      login={user ? (githubLogin(user) ?? user.email ?? null) : null}
      signOut={signOut}
      monitoring={monitoring}
    />
  );
}

// Shown on every dashboard page while the owner is in customer view.
async function CustomerViewBanner() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await inCustomerView(user))) return null;
  return (
    <p className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-900/60 bg-red-950/30 px-4 py-3 text-sm text-zinc-200">
      <span>
        <span className="font-semibold text-white">Customer view.</span> You&rsquo;re seeing BreachFlag as a customer does.
        Payments use Stripe test mode: card 4242 4242 4242 4242, any future date, any CVC.
      </span>
      <Link href="/dashboard/settings#customer-view" className="underline decoration-red-600 underline-offset-4 hover:text-white">
        Turn off
      </Link>
    </p>
  );
}
