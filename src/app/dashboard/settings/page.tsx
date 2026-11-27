import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { githubLogin } from "@/lib/github/identity";
import { createClient } from "@/lib/supabase/server";
import { deleteAccount, openBillingPortal } from "../actions";
import { addWebhook, connectTelegram, removeChannel, revokeAgentKey, setWeeklyEmail, testChannel } from "./alert-actions";
import { AgentConnect } from "./agent-connect";
import { PushToggle } from "./push-toggle";

export const metadata: Metadata = { title: "Settings | BreachFlag" };

type SettingsSearchParams = Promise<{ error?: string; alerts?: string }>;

const ERRORS: Record<string, string> = {
  confirm: "Type delete in the box to confirm.",
  delete: "We couldn't delete your account just now. Please try again, or email us and we'll do it for you.",
  billing: "We couldn't open billing just now. Please try again in a minute.",
};

const ALERT_MESSAGES: Record<string, string> = {
  "added-slack": "Slack connected. Use Send test to check it.",
  "added-discord": "Discord connected. Use Send test to check it.",
  "bad-slack": "That isn't a Slack webhook address. It should start https://hooks.slack.com/services/",
  "bad-discord": "That isn't a Discord webhook address. It should start https://discord.com/api/webhooks/",
  "no-telegram": "Telegram alerts aren't switched on for BreachFlag yet.",
  removed: "Removed.",
  "key-revoked": "Key revoked. Agents using it can no longer reach BreachFlag.",
  "test-sent": "Test alert sent.",
  "test-failed": "The test alert didn't go through. Check the address, or remove it and add it again.",
  "weekly-on": "Weekly email summary turned on.",
  "weekly-off": "Weekly email summary turned off.",
  error: "Something went wrong. Please try again.",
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
  const { error, alerts } = await searchParams;
  const [{ data: channels }, { data: alertSettings }, { data: agentKeys }] = await Promise.all([
    supabase.from("notification_channels").select("id, kind, label, last_error, created_at").order("created_at"),
    supabase.from("notification_settings").select("weekly_email").maybeSingle(),
    supabase.from("api_tokens").select("id, name, prefix, created_at, last_used_at").order("created_at"),
  ]);

  const { data: plans } = await supabase
    .from("entitlements")
    .select("repo, plan, status, paid_until")
    .gt("paid_until", new Date().toISOString())
    .order("paid_until", { ascending: false });
  const { data: customer } = await supabase.from("billing_customers").select("user_id").maybeSingle();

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

      <section id="alerts" className="mt-10 scroll-mt-8 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Alerts</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Apps on the monthly plan are checked every day and on every code change. We only alert you when something new
          appears or gets worse. Each alert links to the report and its fix prompt.
        </p>
        {alerts && ALERT_MESSAGES[alerts] && (
          <p role="status" className={`mt-4 rounded-lg p-3 text-sm ${/bad|error|fail|no-/.test(alerts) ? "bg-red-950 text-red-100" : "bg-zinc-900 text-zinc-200"}`}>
            {ALERT_MESSAGES[alerts]}
          </p>
        )}
        <div className="mt-5 grid gap-4">
          <PushToggle />

          <div className="rounded-lg border border-zinc-800 p-4">
            <p className="font-medium">Slack, Discord or Telegram</p>
            <p className="mt-1 text-sm text-zinc-400">Get alerts in the app you already have on your phone.</p>
            <form action={addWebhook} className="mt-3 flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="hook-url" className="block text-xs text-zinc-500">
                  Slack or Discord webhook address
                </label>
                <input
                  id="hook-url"
                  name="url"
                  type="url"
                  required
                  placeholder="https://hooks.slack.com/services/..."
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-black px-3 py-1.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                />
              </div>
              <button name="kind" value="slack" className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
                Add Slack
              </button>
              <button name="kind" value="discord" className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
                Add Discord
              </button>
            </form>
            <details className="mt-2 text-xs text-zinc-500">
              <summary className="cursor-pointer hover:text-zinc-300">Where do I find the webhook address?</summary>
              <p className="mt-2">
                Slack: create an app at api.slack.com/apps, turn on Incoming Webhooks and add one for your channel.
                Discord: Server settings, Integrations, Webhooks, New webhook, Copy webhook URL.
              </p>
            </details>
            <form action={connectTelegram} className="mt-4">
              <button className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
                Connect Telegram
              </button>
              <span className="ml-3 text-xs text-zinc-500">Opens Telegram. Press Start in the chat to finish.</span>
            </form>
          </div>

          {channels && channels.length > 0 && (
            <ul className="divide-y divide-zinc-800 rounded-lg border border-zinc-800 text-sm">
              {channels.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <span>
                    {c.kind === "push" ? "Notifications on a device" : c.label ?? c.kind}
                    {c.last_error && <span className="ml-2 text-red-400">Last alert failed</span>}
                  </span>
                  <span className="flex gap-2">
                    <form action={testChannel}>
                      <input type="hidden" name="id" value={c.id} />
                      <button className="text-zinc-300 underline underline-offset-4 hover:text-white">Send test</button>
                    </form>
                    <form action={removeChannel}>
                      <input type="hidden" name="id" value={c.id} />
                      <button className="text-zinc-400 underline underline-offset-4 hover:text-white">Remove</button>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <form action={setWeeklyEmail} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 p-4">
            <div>
              <p className="font-medium">Weekly email summary</p>
              <p className="mt-1 text-sm text-zinc-400">
                {alertSettings?.weekly_email ? "On. One email a week with where each app stands." : "Off. Turn on for one email a week with where each app stands."}
              </p>
            </div>
            <input type="hidden" name="weekly" value={alertSettings?.weekly_email ? "off" : "on"} />
            <button className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm hover:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600">
              {alertSettings?.weekly_email ? "Turn off" : "Turn on"}
            </button>
          </form>
        </div>
      </section>

      <section id="agents" className="mt-10 scroll-mt-8 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Your coding agent</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Connect Claude, Cursor or another agent to BreachFlag. It can then list your issues, read the fix prompt and
          ask for a re-scan. It still can&apos;t change anything on its own: it only fixes what you ask it to.
        </p>
        <div className="mt-5">
          <AgentConnect />
        </div>
        {agentKeys && agentKeys.length > 0 && (
          <ul className="mt-4 divide-y divide-zinc-800 rounded-lg border border-zinc-800 text-sm">
            {agentKeys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span>
                  {k.name} <span className="text-zinc-500">({k.prefix}…)</span>
                  <span className="ml-2 text-zinc-500">
                    {k.last_used_at ? `last used ${new Date(k.last_used_at).toLocaleDateString("en-GB", { dateStyle: "medium" })}` : "not used yet"}
                  </span>
                </span>
                <form action={revokeAgentKey}>
                  <input type="hidden" name="id" value={k.id} />
                  <button className="text-zinc-400 underline underline-offset-4 hover:text-white">Revoke</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-10 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Plans and billing</h2>
        {plans && plans.length > 0 ? (
          <ul className="mt-3 space-y-2 text-sm">
            {plans.map((p) => (
              <li key={`${p.repo}-${p.plan}-${p.paid_until}`} className="flex flex-wrap justify-between gap-2">
                <span>{String(p.repo).split("/")[1]}</span>
                <span className="text-zinc-400">
                  {p.plan === "monthly"
                    ? p.status === "active" || p.status === "trialing"
                      ? "Monthly plan"
                      : `Monthly plan (${p.status})`
                    : `One-off pass until ${new Date(p.paid_until as string).toLocaleDateString("en-GB", { dateStyle: "medium" })}`}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-zinc-400">No active plans.</p>
        )}
        {customer && (
          <form action={openBillingPortal} className="mt-4">
            <button
              type="submit"
              className="rounded-lg border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            >
              Manage billing, invoices or cancel
            </button>
          </form>
        )}
      </section>

      <section className="mt-10 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Delete account</h2>
        <p className="mt-2 text-sm text-zinc-400">
          This cancels any subscriptions, removes BreachFlag from your GitHub account and permanently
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
