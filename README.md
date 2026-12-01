# BreachFlag

[![npm](https://img.shields.io/npm/v/breachflag?color=cb3837)](https://www.npmjs.com/package/breachflag) [![downloads](https://img.shields.io/npm/dw/breachflag)](https://www.npmjs.com/package/breachflag) [![license: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE) [![GitHub stars](https://img.shields.io/github/stars/thomaslrw/breachflag?style=social)](https://github.com/thomaslrw/breachflag)

**Your software works. Now check it's legal and safe.**

BreachFlag scans apps built with Lovable, Base44, Bolt, Cursor and Claude Code for the things AI builders skip: leaked keys, open databases, trackers with no cookie consent, missing privacy policies, no way to delete an account, AI endpoints anyone can run up a bill on, and hundreds more. Every issue comes with why it matters and how to fix it, plus one prompt you can paste into your own AI builder to fix them all.

**Try it:** `npx breachflag` · [breachflag.com](https://breachflag.com) · [See every check](https://breachflag.com/checks) · Free and open source (MIT)

![Asking Claude to run npx breachflag on an app and fix everything high](docs/ask-claude.gif)

## Try it in 30 seconds

**Easiest:** open your app in Claude Code, Cursor or any AI coding assistant and ask:

> Run npx breachflag on my app and fix everything high

It runs the scan, reads the report and starts fixing.

**Or run it yourself** in your app's folder:

```bash
npx breachflag
```

It checks your code on your own computer. Nothing is uploaded and no account is needed.

> **Needs Node.js.** If you get "command not found", install the LTS version free from [nodejs.org](https://nodejs.org) (about 2 minutes), then restart your terminal or AI assistant and try again. Or skip it and run the [full scan on breachflag.com](https://breachflag.com) with GitHub instead, no Node.js needed.

![npx breachflag finding issues in an app](docs/demo.gif)


- `npx breachflag path/to/app` scans another folder
- `npx breachflag --full` opens the full scan for this app in your browser
- `npx breachflag --json` prints the results as JSON
- `npx breachflag --fail-on high` exits with code 1 if anything high is found, handy in CI
- When Claude Code, Cursor, Codex or a similar assistant runs it, BreachFlag prints a markdown table of the issues and asks the assistant to show it and offer fixes. Use `--no-agent` for the normal output, or `--agent` to get the table yourself
- It sends anonymous usage counts after each scan: version, issue counts, the IDs of checks that found something and the AI builder used. Never code, file names or repository names. Turn off with `--no-telemetry` or `DO_NOT_TRACK=1`

### Skipping files

To keep files out of the scan, such as example code, docs with sample keys or rule definitions, list them in a `.breachflagignore` file in your repository's root. It works like a simple `.gitignore`:

```
# one pattern per line
docs/
src/examples/**
*.snap
```

Test folders and fixtures are always skipped.

## Free check vs full scan

| | `npx breachflag` (free) | [breachflag.com](https://breachflag.com) full scan |
| --- | --- | --- |
| Where it runs | Your computer. Nothing uploaded | BreachFlag's servers, read-only GitHub access |
| Checks | About 280 code checks | All 442 |
| Keys, database rules, cookies, privacy, payments, accessibility in your code | ✅ | ✅ |
| A fix for every issue | ✅ | ✅ |
| Your live site, visited like a real user | | ✅ |
| Git history: keys you deleted but never revoked | | ✅ |
| AI review of your privacy policy, terms and copy | | ✅ |
| Public record and package vulnerability checks | | ✅ |
| One prompt that fixes everything | | ✅ |
| Daily monitoring and alerts | | ✅ |
| Price | Free forever | First full scan free. Then £4.99 a month (£49 a year) for your first app, £3.99 (£39) for each extra one |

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

Issues and pull requests are welcome, especially new checks. A good check has a clear title, says why it matters in plain words, and gives a fix someone can paste into their AI builder. Keep each change in its own pull request. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started, or pick up a [good first issue](https://github.com/thomaslrw/breachflag/labels/good%20first%20issue). Found a false positive? [Report it here](https://github.com/thomaslrw/breachflag/issues/new?template=false-positive.yml).

Found a security issue in BreachFlag itself? See [SECURITY.md](SECURITY.md).

## Licence

[MIT](LICENSE). The BreachFlag name and logo aren't covered by the licence, so if you run your own public version, please give it your own name.
