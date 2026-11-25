# BreachFlag

Compliance scans for AI-built apps. Paste a web URL, an app store link or a GitHub repo, and BreachFlag flags possible compliance issues: privacy, cookies, legal pages, payments, accessibility, security and more.

BreachFlag is an automated check, not legal advice.

## Stack

- Next.js (App Router, TypeScript, Tailwind) for the website and app, hosted on Vercel
- Supabase for the database, sign-in and saved reports
- A separate scan worker for the headless browser (added later)

## Supabase setup (once)

1. In Supabase, open SQL Editor, paste `supabase/migrations/0001_initial_schema.sql` and run it.
2. In Authentication > URL Configuration, set the Site URL to the production address and add the Vercel preview addresses to Redirect URLs.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev
```

Open http://localhost:3000.

## Rules for this repo

- Every change goes in its own pull request.
- Secrets live in Vercel environment variables, never in the code.
- Reports say "issue found", never "compliant" or "in breach".

## Code scanner

`src/scanner` reads a repository and returns findings tagged with baseline check IDs. It has no Next.js imports, so it can run on the scan worker.

- `npm run scan -- path/to/repo` prints a report (`--json` for raw output)
- `npm test` runs the scanner against `test/fixtures/leaky-app` and `test/fixtures/clean-app`

The fixture keys are fake.
