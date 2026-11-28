# BreachFlag

[![npm](https://img.shields.io/npm/v/breachflag?color=cb3837)](https://www.npmjs.com/package/breachflag) [![downloads](https://img.shields.io/npm/dw/breachflag)](https://www.npmjs.com/package/breachflag) [![license: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) [![GitHub stars](https://img.shields.io/github/stars/thomaslrw/breachflag?style=social)](https://github.com/thomaslrw/breachflag)

**Your AI-built app works. Now check it's legal and safe.**

BreachFlag scans apps built with Lovable, Base44, Bolt, Cursor and Claude Code for the things AI builders skip: leaked keys, open databases, trackers with no cookie consent, missing privacy policies, no way to delete an account, AI endpoints anyone can run up a bill on, and hundreds more. Every issue comes with why it matters and how to fix it, plus one prompt you can paste into your own AI builder to fix them all.

**Try it:** `npx breachflag` · [breachflag.com](https://breachflag.com) · [See every check](https://breachflag.com/checks) · Free and open source (MIT)

![npx breachflag finding issues in an app](docs/demo.gif)

## Try it in 30 seconds

In your app's folder, run:

```bash
npx breachflag
```

It checks your code on your own computer. Nothing is uploaded and no account is needed. You get a report in your terminal:

```
[HIGH] Tracking tools with no cookie consent
  Fix: Add a consent banner with equally clear Accept and Reject buttons, and only
  load these tools after the visitor accepts.

[HIGH] Secret exposed to the browser through a public variable src/app/page.tsx:5
  Found: NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY
  Fix: Rename the variable without the public prefix and only read it in server code.

23 issues found: 11 high, 10 medium, 2 low
```

- `npx breachflag path/to/app` scans another folder
- `npx breachflag --json` prints the results as JSON
- `npx breachflag --fail-on high` exits with code 1 if anything high is found, handy in CI

## What it checks

| Area | Examples |
| --- | --- |
| **Privacy and cookies** | Trackers that run before anyone clicks Accept, a privacy policy that doesn't match what the app collects, no way to delete an account |
| **Security** | Keys in code or Git history, database tables anyone can read, other users' data reachable by changing an ID, paid features unlocked in the browser |
| **Surprise bills** | AI endpoints with no limits, sign-up forms bots can hammer |
| **Consumer law and payments** | Subscription, renewal and refund wording, the 14-day right to cancel |
| **Accessibility** | Screen reader and keyboard access |
| **AI and app stores** | Telling users when they're talking to AI, store rules that get apps removed |

The full list is in [`src/lib/baseline-data.ts`](src/lib/baseline-data.ts) and [`src/lib/security-data.ts`](src/lib/security-data.ts), or at [breachflag.com/checks](https://breachflag.com/checks).

BreachFlag runs automated checks. It's not legal advice or a penetration test, and it never says your app is "compliant". It tells you what it found.

## Two ways to use it

**1. The hosted version: [breachflag.com](https://breachflag.com)**

![breachflag.com](docs/screenshot.png)

Connect GitHub (read-only, you pick the repos) and BreachFlag runs every check on your code and its history, visits your live site like a normal visitor, and shows the results as it goes. It can watch your app every day and on every push, alert you on your phone, Slack or Discord, and let your coding agent read the results over MCP.

**2. Run the whole thing yourself**
Everything on breachflag.com is in this repo. See [Self-hosting](#self-hosting).

## How it works

```
your repo ──► src/scanner   reads the code, config and Git history
          ──► src/live      visits the live site like a normal visitor (Playwright)
          ──► src/ai        optional AI review of what the rules can't decide
          ──► findings      tagged with check IDs, saved to Supabase
                          ──► dashboard, alerts, fix prompt, MCP
```

- `src/app`: the website and dashboard (Next.js App Router)
- `src/scanner`: the code scanner. No Next.js imports, so it runs anywhere
- `packages/cli`: `npx breachflag`, the scanner bundled into one file
- `src/live`: live site checks
- `worker`: the scan worker (runs scans, daily watching and alerts)
- `supabase/migrations`: the database

## Self-hosting

You need Node 20+, a [Supabase](https://supabase.com) project and a [GitHub App](https://docs.github.com/en/apps/creating-github-apps). Stripe is optional: leave it out and billing stays off, so every app gets full scans, daily checks and alerts.

1. **Database.** In Supabase's SQL Editor, run each file in `supabase/migrations` in order.
2. **GitHub App.** Create one with read-only access to repository contents and metadata, a webhook pointing at `https://your-domain/api/github/webhook`, and the callback `https://your-domain/api/github/callback`.
3. **Settings.** Copy `.env.example` to `.env.local` and fill it in. Every variable is explained there.
4. **Web app.** `npm run dev` locally, or deploy to Vercel (or anywhere that runs Next.js).
5. **Worker.** `npm run worker`, or deploy `worker/Dockerfile` (there's a `railway.json` for Railway). It needs the same settings.
6. **AI review (optional).** Add your own `OPENAI_API_KEY` or `ANTHROPIC_API_KEY`. Leave both empty to turn it off.

## Development

```bash
npm install
cp .env.example .env.local
npm run dev     # http://localhost:3000
npm test        # scanner, CLI, billing and worker tests
npm run build:cli && node packages/cli/dist/cli.js ../your-app   # try the CLI locally
```

The keys in `test/fixtures` are fake.

## Contributing

Issues and pull requests are welcome, especially new checks. A good check has a clear title, says why it matters in plain words, and gives a fix someone can paste into their AI builder. Keep each change in its own pull request.

## Licence

[MIT](LICENSE). The BreachFlag name and logo aren't covered by the licence, so if you run your own public version, please give it your own name.
