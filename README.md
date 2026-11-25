# BreachFlag

Compliance scans for AI-built apps. Paste a web URL, an app store link or a GitHub repo, and BreachFlag flags possible compliance issues: privacy, cookies, legal pages, payments, accessibility, security and more.

BreachFlag is an automated check, not legal advice.

## Stack

- Next.js (App Router, TypeScript, Tailwind) for the website and app, hosted on Vercel
- Supabase for the database, sign-in and saved reports
- A separate scan worker for the headless browser (added later)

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
