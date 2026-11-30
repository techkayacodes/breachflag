import { startScan } from "@/app/dashboard/actions";
import { SubmitButton } from "@/components/submit-button";

export const BUTTON =
  "rounded-lg px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";
export const PRIMARY = `${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`;
export const SECONDARY = `${BUTTON} border border-zinc-700 text-zinc-200 hover:bg-zinc-900`;

export const SEVERITY = {
  high: { label: "High", className: "text-red-500" },
  med: { label: "Medium", className: "text-zinc-200" },
  low: { label: "Low", className: "text-zinc-400" },
} as const;

export function ScanButton({ repo, installationId, label, primary }: { repo: string; installationId: number; label: string; primary?: boolean }) {
  return (
    <form action={startScan}>
      <input type="hidden" name="installation_id" value={installationId} />
      <input type="hidden" name="repo" value={repo} />
      <SubmitButton pending="Starting scan…" className={primary ? PRIMARY : SECONDARY}>
        {label}
      </SubmitButton>
    </form>
  );
}

export function PageHeader({ title, sub, children }: { title: string; sub?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {sub && <p className="mt-1 text-sm text-zinc-500">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-3">{children}</div>}
    </div>
  );
}
