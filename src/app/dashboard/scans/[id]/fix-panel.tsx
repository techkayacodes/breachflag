import { AutoRefresh } from "@/components/auto-refresh";
import { canOpenPullRequests, getInstallation } from "@/lib/github/app";
import { requestFix } from "../../actions";

type FixJob = {
  status: "queued" | "running" | "done" | "nothing" | "failed";
  pr_url: string | null;
  summary: { fixes?: string[]; error?: string } | null;
};

const BUTTON =
  "rounded-lg px-4 py-2 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 focus-visible:ring-offset-black";

export async function FixPanel({
  scanId,
  installationId,
  fixable,
  job,
}: {
  scanId: string;
  installationId: number | null;
  fixable: number;
  job: FixJob | null;
}) {
  if (!installationId) return null;

  if (job && (job.status === "queued" || job.status === "running")) {
    return (
      <Panel>
        <AutoRefresh every={3000} />
        <p className="font-medium" aria-live="polite">Opening a pull request with fixes…</p>
        <p className="mt-1 text-sm text-zinc-400">This usually takes under a minute.</p>
      </Panel>
    );
  }
  if (job?.status === "done" && job.pr_url) {
    return (
      <Panel>
        <p className="font-medium">Pull request opened with {job.summary?.fixes?.length ?? 0} fix{job.summary?.fixes?.length === 1 ? "" : "es"}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-zinc-400">
          {(job.summary?.fixes ?? []).map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-zinc-400">
          Review the changes on GitHub, then merge. Lovable and Bolt pull merged changes back in automatically. Scan
          again afterwards to update this report.
        </p>
        <a href={job.pr_url} className={`${BUTTON} mt-4 inline-block bg-white text-zinc-900 hover:bg-zinc-200`}>
          Review pull request on GitHub
        </a>
      </Panel>
    );
  }

  let allowed = true;
  try {
    allowed = canOpenPullRequests(await getInstallation(installationId));
  } catch {
    allowed = true; // let the job report a clear error instead
  }

  return (
    <Panel>
      <p className="font-medium">
        {fixable > 0
          ? `We can fix ${fixable} of these for you`
          : "Let BreachFlag fix what it can"}
      </p>
      <p className="mt-1 text-sm text-zinc-400">
        We&apos;ll open one pull request in your repository with the fixes, plus a to-do list for the rest.
        Nothing changes until you review and merge it.
      </p>
      {job?.status === "nothing" && (
        <p className="mt-3 text-sm text-zinc-300">Last time there was nothing we could fix automatically. Everything here needs a decision from you.</p>
      )}
      {job?.status === "failed" && (
        <p role="alert" className="mt-3 rounded-lg bg-red-950 p-3 text-sm text-red-100">
          {job.summary?.error ?? "The pull request couldn't be opened. Please try again."}
        </p>
      )}
      {!allowed ? (
        <div className="mt-4">
          <p className="text-sm text-zinc-300">
            First, allow BreachFlag to open pull requests. On GitHub, click <strong>Review request</strong>, then{" "}
            <strong>Accept new permissions</strong>, then come back here.
          </p>
          <a
            href={`https://github.com/settings/installations/${installationId}`}
            className={`${BUTTON} mt-3 inline-block bg-white text-zinc-900 hover:bg-zinc-200`}
          >
            Allow on GitHub
          </a>
        </div>
      ) : (
        <form action={requestFix} className="mt-4">
          <input type="hidden" name="scan_id" value={scanId} />
          <button type="submit" className={`${BUTTON} bg-white text-zinc-900 hover:bg-zinc-200`}>
            Fix everything we can
          </button>
        </form>
      )}
    </Panel>
  );
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 rounded-xl border border-zinc-700 p-5">{children}</div>;
}
