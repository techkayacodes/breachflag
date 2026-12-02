import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SubmitButton } from "@/components/submit-button";
import { Toast, type ToastMessages } from "@/components/toast";
import { billingOn } from "@/lib/billing-mode";
import { isFreeAccount } from "@/lib/billing";
import { customerViewReady, inCustomerView } from "@/lib/customer-view";
import { githubLogin } from "@/lib/github/identity";
import { createClient } from "@/lib/supabase/server";
import { deleteAccount, openBillingPortal, setCustomerView, stopProtecting } from "../actions";
import { addWebhook, removeChannel, revokeAgentKey, setWeeklyEmail, testChannel } from "./alert-actions";
import { AgentConnect } from "./agent-connect";
import { PushToggle } from "./push-toggle";

export const metadata: Metadata = { title: "Settings | BreachFlag" };

type SettingsSearchParams = Promise<{ error?: string; alerts?: string }>;

const ERRORS: Record<string, string> = {
  confirm: "Type delete in the box to confirm.",
  delete: "We couldn't delete your account just now. Please try again, or email us and we'll do it for you.",
  billing: "We couldn't open billing just now. Please try again in a minute.",
};

const ALERT_MESSAGES: ToastMessages = {
  "added-slack": { text: "Slack connected. Use Send test to check it." },
  "added-discord": { text: "Discord connected. Use Send test to check it." },
  "bad-slack": { text: "That isn't a Slack webhook address. It should start https://hooks.slack.com/services/", bad: true },
  "bad-discord": { text: "That isn't a Discord webhook address. It should start https://discord.com/api/webhooks/", bad: true },
  removed: { text: "Removed." },
  "key-revoked": { text: "Key revoked. Agents using it can no longer reach BreachFlag." },
  "test-sent": { text: "Test alert sent." },
  "test-failed": { text: "The test alert didn't go through. Check the address, or remove it and add it again.", bad: true },
  "weekly-on": { text: "Weekly email summary turned on." },
  "weekly-off": { text: "Weekly email summary turned off." },
  error: { text: "Something went wrong. Please try again.", bad: true },
};

const BILLING_MESSAGES: ToastMessages = {
  removed: { text: "Stopped monitoring that app. It's off your bill from now, with a credit for the unused time." },
  "ends-later": { text: "Monitoring will end at the end of your current billing period. You won't be charged again." },
  error: { text: "We couldn't change that just now. Please try again in a minute.", bad: true },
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
  const [{ data: channels }, { data: alertSettings }, { data: agentKeys }] = await Promise.all([
    supabase.from("notification_channels").select("id, kind, label, last_error, created_at").order("created_at"),
    supabase.from("notification_settings").select("weekly_email").maybeSingle(),
    supabase.from("api_tokens").select("id, name, prefix, created_at, last_used_at").order("created_at"),
  ]);

  const test = await inCustomerView(user);
  const owner = isFreeAccount(user);
  const { data: plans } = await supabase
    .from("entitlements")
    .select("repo, plan, status, paid_until, stripe_subscription_id")
    .eq("livemode", !test)
    .gt("paid_until", new Date().toISOString())
    .order("paid_until", { ascending: false });
  const { data: customerRow } = await supabase.from("billing_customers").select("stripe_customer_id, stripe_test_customer_id").maybeSingle();
  const customer = test ? customerRow?.stripe_test_customer_id : customerRow?.stripe_customer_id;

  const { data: installations } = await supabase
    .from("github_installations")
    .select("id, account_login, suspended_at")
    .order("created_at");

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <div className="grid gap-x-12 xl:grid-cols-2">

      <section className="mt-10 min-w-0 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Account</h2>
        <dl className="mt-3 grid grid-cols-[8rem_1fr] gap-y-2 text-sm">
          <dt className="text-zinc-500">GitHub user</dt>
          <dd>{githubLogin(user) ?? "Unknown"}</dd>
          <dt className="text-zinc-500">Email</dt>
          <dd className="break-all">{user.email ?? "None shared"}</dd>
        </dl>
      </section>

      <section className="mt-10 min-w-0 border-t border-zinc-800 pt-6">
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

      <section id="alerts" className="mt-10 min-w-0 scroll-mt-8 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Alerts</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Apps with Monitoring are checked every day and on every code change. We only alert you when something new
          appears or gets worse. Each alert links to the report and its fix prompt.
        </p>
        <Toast param="alerts" messages={ALERT_MESSAGES} />
        <div className="mt-5 grid gap-4">
          <PushToggle />

          <div className="rounded-lg p-4 glass">
            <p className="font-medium">Slack or Discord</p>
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
                  className="mt-1 w-full glass-inset rounded-lg px-3 py-1.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                />
              </div>
              <SubmitButton name="kind" value="slack" pending="Adding…" className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button">
                Add Slack
              </SubmitButton>
              <SubmitButton name="kind" value="discord" pending="Adding…" className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button">
                Add Discord
              </SubmitButton>
            </form>
            <details className="mt-2 text-xs text-zinc-500">
              <summary className="cursor-pointer hover:text-zinc-300">Where do I find the webhook address?</summary>
              <p className="mt-2">
                Slack: create an app at api.slack.com/apps, turn on Incoming Webhooks and add one for your channel.
                Discord: Server settings, Integrations, Webhooks, New webhook, Copy webhook URL.
              </p>
            </details>
          </div>

          {channels && channels.length > 0 && (
            <ul className="divide-y divide-zinc-800 rounded-lg text-sm glass">
              {channels.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <span>
                    {c.kind === "push" ? "Notifications on a device" : c.label ?? c.kind}
                    {c.last_error && <span className="ml-2 text-red-400">Last alert failed</span>}
                  </span>
                  <span className="flex gap-2">
                    <form action={testChannel}>
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton pending="Sending…" className="text-zinc-300 underline underline-offset-4 hover:text-white">
                        Send test
                      </SubmitButton>
                    </form>
                    <form action={removeChannel}>
                      <input type="hidden" name="id" value={c.id} />
                      <SubmitButton pending="Removing…" className="text-zinc-400 underline underline-offset-4 hover:text-white">
                        Remove
                      </SubmitButton>
                    </form>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <form action={setWeeklyEmail} className="flex flex-wrap items-center justify-between gap-3 rounded-lg p-4 glass">
            <div>
              <p className="font-medium">Weekly email summary</p>
              <p className="mt-1 text-sm text-zinc-400">
                {alertSettings?.weekly_email ? "On. One email a week with where each app stands." : "Off. Turn on for one email a week with where each app stands."}
              </p>
            </div>
            <input type="hidden" name="weekly" value={alertSettings?.weekly_email ? "off" : "on"} />
            <SubmitButton pending="Saving…" className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button">
              {alertSettings?.weekly_email ? "Turn off" : "Turn on"}
            </SubmitButton>
          </form>
        </div>
      </section>

      <section id="agents" className="mt-10 min-w-0 scroll-mt-8 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Your coding agent</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Connect Claude, Cursor or another agent to BreachFlag. It can then list your issues, read the fix prompt and
          ask for a re-scan. It still can&apos;t change anything on its own: it only fixes what you ask it to.
        </p>
        <div className="mt-5">
          <AgentConnect />
        </div>
        {agentKeys && agentKeys.length > 0 && (
          <ul className="mt-4 divide-y divide-zinc-800 rounded-lg text-sm glass">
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
                  <SubmitButton pending="Revoking…" className="text-zinc-400 underline underline-offset-4 hover:text-white">
                    Revoke
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="billing" className="mt-10 min-w-0 scroll-mt-8 border-t border-zinc-800 pt-6">
        <h2 className="text-lg font-semibold">Plans and billing</h2>
        <Toast param="billing" messages={BILLING_MESSAGES} />
        {!billingOn() && !test ? (
          <p className="mt-3 text-sm text-zinc-400">
            Billing is off. Every connected app gets full scans, daily checks and alerts.
          </p>
        ) : owner && !test ? (
          <p className="mt-3 text-sm text-zinc-400">
            Your account has free access to everything. Turn on customer view below to try billing the way customers do.
          </p>
        ) : plans && plans.length > 0 ? (
          <ul className="mt-3 divide-y divide-zinc-800 rounded-lg text-sm glass">
            {plans.map((p) => (
              <li key={`${p.repo}-${p.plan}-${p.paid_until}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span>
                  {String(p.repo).split("/")[1]}
                  <span className="ml-2 text-zinc-400">
                    {p.plan === "monthly"
                      ? p.status === "active" || p.status === "trialing"
                        ? "Monitored"
                        : `Monitoring (${p.status})`
                      : `One-off pass until ${new Date(p.paid_until as string).toLocaleDateString("en-GB", { dateStyle: "medium" })}`}
                  </span>
                </span>
                {p.stripe_subscription_id && (
                  <form action={stopProtecting}>
                    <input type="hidden" name="repo" value={p.repo as string} />
                    <SubmitButton pending="Stopping…" className="text-zinc-400 underline underline-offset-4 hover:text-white">
                      Stop monitoring
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-zinc-400">No active plans.</p>
        )}
        {customer && (
          <form action={openBillingPortal} className="mt-4">
            <SubmitButton
              pending="Opening Stripe…"
              className="rounded-lg px-3 py-1.5 text-sm text-zinc-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button"
            >
              Manage billing, invoices or cancel
            </SubmitButton>
          </form>
        )}
      </section>

      {owner && (
        <section id="customer-view" className="mt-10 min-w-0 scroll-mt-8 border-t border-zinc-800 pt-6">
          <h2 className="text-lg font-semibold">Customer view</h2>
          <p className="mt-2 text-sm text-zinc-400">
            Only you can see this. Customer view switches off your free access, so you see and use BreachFlag exactly as a
            paying customer does: the buy page, checkout, adding and removing apps, and cancelling. Payments use Stripe&rsquo;s
            test mode, so nothing is really charged. Use card <span className="font-mono text-zinc-200">4242 4242 4242 4242</span>{" "}
            with any future date and any CVC.
          </p>
          {customerViewReady() ? (
            <form action={setCustomerView} className="mt-4">
              <input type="hidden" name="on" value={test ? "0" : "1"} />
              <SubmitButton
                pending="Switching…"
                className="rounded-lg px-3 py-1.5 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600 glass-button"
              >
                {test ? "Turn off customer view" : "Turn on customer view"}
              </SubmitButton>
            </form>
          ) : (
            <div className="mt-4 rounded-lg p-4 text-sm text-zinc-300 glass">
              <p className="font-medium">To turn it on, add your Stripe test keys:</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-zinc-400">
                <li>In Stripe, switch to Test mode and copy the secret key (sk_test_…).</li>
                <li>Add it to Vercel and Railway as STRIPE_TEST_SECRET_KEY.</li>
                <li>Still in Test mode, add a webhook to https://breachflag.com/api/stripe/webhook with the same events as the live one, and add its signing secret to Vercel as STRIPE_TEST_WEBHOOK_SECRET.</li>
                <li>Redeploy, then come back here.</li>
              </ol>
            </div>
          )}
        </section>
      )}

      <section className="mt-10 min-w-0 border-t border-zinc-800 pt-6">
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
              className="mt-1 w-48 glass-inset rounded-lg px-3 py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
            />
          </div>
          <SubmitButton
            pending="Deleting…"
            className="rounded-lg bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            Delete my account
          </SubmitButton>
        </form>
      </section>
      </div>
    </div>
  );
}
