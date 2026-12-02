"use client";

// The dashboard's sidebar: an app switcher at the top, that app's pages under
// it, and the account at the bottom. On phones it opens from a menu button.
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/logo";

type Props = { apps: string[]; login: string | null; signOut: () => void; monitoring: boolean };

const APP_PAGES = [
  { page: "", label: "Overview" },
  { page: "issues", label: "Issues" },
  { page: "scans", label: "Scans" },
];

function useCurrentApp(apps: string[]): string | null {
  const path = usePathname();
  const params = useSearchParams();
  const m = path.match(/^\/dashboard\/app\/([^/]+)\/([^/]+)/);
  const fromPath = m ? `${decodeURIComponent(m[1])}/${decodeURIComponent(m[2])}` : null;
  const wanted = fromPath ?? params.get("repo");
  return apps.find((a) => a.toLowerCase() === wanted?.toLowerCase()) ?? null;
}

const item = (active: boolean) =>
  `flex items-center rounded-lg px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 ${
    active ? "bg-zinc-900 text-white" : "text-zinc-400 hover:bg-zinc-950 hover:text-white"
  }`;

// The logo, with "Monitoring" and a pulsing red dot under it when the account has Monitoring.
function Brand({ monitoring, onNavigate, className = "" }: { monitoring: boolean; onNavigate?: () => void; className?: string }) {
  return (
    <Link href="/dashboard" onClick={onNavigate} className={`flex flex-col gap-1 font-semibold tracking-tight ${className}`}>
      <span className="flex items-center gap-2">
        <LogoMark height={13} />
        BreachFlag
      </span>
      {monitoring && (
        <span className="flex items-center gap-1.5 pl-0.5 text-[11px] font-medium tracking-normal text-red-500">
          <span aria-hidden="true" className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75 motion-reduce:hidden" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-600" />
          </span>
          Monitoring
        </span>
      )}
    </Link>
  );
}

function Nav({ apps, login, signOut, monitoring, onNavigate }: Props & { onNavigate?: () => void }) {
  const path = usePathname();
  const current = useCurrentApp(apps);
  const [switching, setSwitching] = useState(false);
  const base = current ? `/dashboard/app/${current}` : null;
  const name = current?.split("/")[1];

  return (
    <div className="flex h-full flex-col gap-6 p-4">
      <Brand monitoring={monitoring} onNavigate={onNavigate} className="px-2 pt-1" />

      {apps.length > 0 && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setSwitching((s) => !s)}
            aria-expanded={switching}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-800 px-3 py-2 text-left text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 hover:border-zinc-700"
          >
            <span className="min-w-0">
              <span className="block text-xs text-zinc-500">App</span>
              <span className="block truncate font-medium">{name ?? "Choose an app"}</span>
            </span>
            <span aria-hidden="true" className="text-zinc-500">
              ⌄
            </span>
          </button>
          {switching && (
            <ul className="absolute inset-x-0 top-full z-50 mt-1 max-h-72 overflow-y-auto rounded-lg border border-zinc-800 bg-black p-1 shadow-xl">
              {apps.map((a) => (
                <li key={a}>
                  <Link
                    href={`/dashboard/app/${a}`}
                    onClick={() => (setSwitching(false), onNavigate?.())}
                    className={`block truncate rounded-md px-3 py-2 text-sm ${a === current ? "bg-zinc-900 text-white" : "text-zinc-300 hover:bg-zinc-900"}`}
                  >
                    {a.split("/")[1]}
                    <span className="ml-2 text-xs text-zinc-500">{a.split("/")[0]}</span>
                  </Link>
                </li>
              ))}
              <li className="mt-1 border-t border-zinc-900 pt-1">
                <Link href="/dashboard" onClick={() => (setSwitching(false), onNavigate?.())} className="block rounded-md px-3 py-2 text-sm text-zinc-400 hover:bg-zinc-900">
                  All apps
                </Link>
              </li>
            </ul>
          )}
        </div>
      )}

      {base && current && (
        <nav aria-label={`${name} pages`} className="flex flex-col gap-0.5">
          {APP_PAGES.map(({ page, label }) => {
            const href = page ? `${base}/${page}` : base;
            const active = page ? path.startsWith(href) : path === href;
            return (
              <Link key={label} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined} className={item(active)}>
                {label}
              </Link>
            );
          })}
          <Link
            href={`/dashboard/site?repo=${encodeURIComponent(current)}`}
            onClick={onNavigate}
            aria-current={path === "/dashboard/site" ? "page" : undefined}
            className={item(path === "/dashboard/site")}
          >
            Live site
          </Link>
          <Link
            href={`/dashboard/connections?repo=${encodeURIComponent(current)}`}
            onClick={onNavigate}
            aria-current={path === "/dashboard/connections" ? "page" : undefined}
            className={item(path === "/dashboard/connections")}
          >
            Connections
          </Link>
        </nav>
      )}

      <nav aria-label="Account" className="mt-auto flex flex-col gap-0.5 border-t border-zinc-900 pt-4">
        <Link href="/dashboard" onClick={onNavigate} aria-current={path === "/dashboard" ? "page" : undefined} className={item(path === "/dashboard")}>
          All apps
        </Link>
        <Link href="/dashboard/rules" onClick={onNavigate} aria-current={path.startsWith("/dashboard/rules") ? "page" : undefined} className={item(path.startsWith("/dashboard/rules"))}>
          Rule changes
        </Link>
        <Link href="/dashboard/settings" onClick={onNavigate} aria-current={path.startsWith("/dashboard/settings") ? "page" : undefined} className={item(path.startsWith("/dashboard/settings"))}>
          Settings
        </Link>
        <a href="mailto:contact@breachflag.com" className={item(false)}>
          Help and feedback
        </a>
        <form action={signOut} className="mt-2 flex items-center justify-between gap-2 px-3">
          <span className="truncate text-xs text-zinc-500">{login}</span>
          <button type="submit" className="shrink-0 rounded-md px-2 py-1 text-xs text-zinc-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button">
            Sign out
          </button>
        </form>
      </nav>
    </div>
  );
}

export function Sidebar(props: Props) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(false);
  }
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-zinc-900 lg:block">
        <Nav {...props} />
      </aside>

      <div className="glass-bar sticky top-0 z-40 flex items-center justify-between px-4 py-3 lg:hidden">
        <Brand monitoring={props.monitoring} />
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          aria-expanded={open}
          className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button"
        >
          Menu
        </button>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-black/70" />
          <div className="absolute inset-y-0 left-0 w-72 border-r border-zinc-900 bg-black">
            <Nav {...props} onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
