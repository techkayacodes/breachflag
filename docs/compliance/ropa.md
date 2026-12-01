# Record of processing activities

Controller: Thomas Whitehead, trading as BreachFlag. ICO registration ZC280425. Contact: the address on breachflag.com/privacy.
No data protection officer is required (small business, no large-scale special category data or systematic monitoring).
Last reviewed: 30 November 2026.

| # | Activity | People | Data | Purpose | Lawful basis | Recipients (processors) | Where | Kept for |
|---|---|---|---|---|---|---|---|---|
| 1 | Accounts and sign-in | Users | GitHub username, user ID, email, avatar, sign-in times, terms version agreed | Give users an account | Contract | Supabase, GitHub, Vercel | UK (Supabase London), US (Vercel, GitHub) | Until the account is deleted |
| 2 | Code scans | Users (and any personal data that happens to be in their code) | Temporary copy of the repository; results: issue, file, line, short excerpt, first characters of secrets | Run the scans users ask for | Contract | Railway, GitHub, Supabase | US (Railway), UK | Code copy: deleted after each scan (about a minute). Results: until deleted by the user |
| 3 | AI review | As above | Summary of code, pages and policies with environment files left out and keys, emails and phone numbers removed | Judge some checks | Contract | OpenAI, Anthropic (fallback) | US | Not kept by us beyond the result; providers keep API data under their own retention terms (up to 30 days) and don't train on it |
| 4 | Live-site scans | Users; visitors to their site are not involved | Site address, verification code, requests, cookies and page text seen by a first-time visitor; Supabase row counts only | Produce the live-site report | Contract | Railway, Supabase | US, UK | Until deleted by the user |
| 5 | Read-only connections | Users | Encrypted Supabase or Stripe read-only key; settings read with it | Check platform settings | Contract | Supabase, Railway | UK, US | Until the connection is removed |
| 6 | Payments | Paying users | Stripe customer ID, plan, dates, consent time and terms version | Take payment, give access | Contract; legal obligation (tax records) | Stripe (also an independent controller for fraud) | US, EU | Six years from the end of the tax year |
| 7 | Emails and alerts | Users who opt in or pay | Email, app name, issue titles; push subscription; Slack or Discord webhook | Tell users about new issues and purchases | Contract | Resend, browser push services, Slack, Discord | US | Until turned off or the account is deleted |
| 8 | Site analytics | Visitors | Page views and referrers, no cookies, not identifying | Know how the site is used | Legitimate interest (see lia.md) | Vercel | US | Vercel discards visitor hashes within 24 hours |
| 9 | Error reports | Users and visitors | Page, browser, error message; cookies, request details and signed-in addresses removed | Fix problems | Legitimate interest (see lia.md) | Sentry (EU region) | EU (Germany) | Sentry's retention for our plan (30 to 90 days) |
| 10 | CLI statistics | People running `npx breachflag` | Anonymous counts: version, severities, check IDs, builder, agent or CI. No IP stored | Publish statistics, improve checks | Legitimate interest (see lia.md) | Supabase, Vercel | UK, US | Indefinitely (anonymous) |
| 11 | Hosting logs and security | Visitors and users | IP address, browser, requests | Keep the service secure | Legitimate interest (see lia.md) | Vercel, Railway, Supabase | US, UK | Providers' short log periods |
| 12 | Public record checks | Users' businesses | Domain names, ICO number shown on the site, App Store and Google Play listings | Check compliance claims | Contract | Public registers, OSV (package names only) | Various | With the scan results |

## International transfers

US providers are covered by the UK Extension to the EU-US Data Privacy Framework where they are certified, or by the UK International Data Transfer Addendum in their data processing terms. Thomas should keep a copy (or link) of each provider's DPA:

- [ ] Vercel
- [ ] Supabase
- [ ] Railway
- [ ] Stripe
- [ ] Resend
- [ ] Sentry
- [ ] OpenAI
- [ ] Anthropic

## Security measures

Row-level security on every Supabase table; read-only keys encrypted at rest; code copies deleted after each scan; secrets stored only as a prefix; redaction before AI review; HTTPS and security headers including a Content Security Policy; GitHub sign-in only (no passwords stored); 2FA on all provider accounts (Thomas to confirm).
