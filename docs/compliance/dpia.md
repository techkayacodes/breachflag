# Data protection impact assessment

A DPIA isn't strictly required (no large-scale special category data, no systematic monitoring of public spaces), but two parts of BreachFlag handle data users don't fully control, so it's good practice to assess them.

Assessor: Thomas Whitehead. Date: 30 November 2026. Next review: May 2027 or before any big change.

## What is assessed

1. **Code scanning and AI review.** Users' repositories may contain personal data (test fixtures, seed files, hard-coded emails, customer data committed by mistake). Parts of the code are sent to OpenAI or Anthropic.
2. **Live-site scanning.** The scanner visits a user's live site and tests whether Supabase tables can be read with the public key.

## Necessity and proportionality

- Users choose which repositories and sites to scan, and must verify they own a live site before it is scanned.
- Code copies are deleted after each scan. Only results and short excerpts are kept.
- Secrets are stored only as their first few characters.
- AI review leaves out environment files and removes keys, email addresses and phone numbers first (`src/ai/review.ts`). The providers don't train on API data.
- Supabase tests ask only for a count of rows, never the rows themselves.
- Read-only keys are encrypted and deleted when the connection is removed.

## Risks

| Risk | Likelihood | Severity | Measures | Remaining risk |
|---|---|---|---|---|
| Personal data in a user's code reaches an AI provider | Possible | Medium | Redaction of keys, emails, phone numbers; env files excluded; DPAs; no training | Low |
| Excerpts in results contain personal data | Possible | Low | Short excerpts only; RLS so only the owner sees them; user can delete | Low |
| Someone scans a site they don't own | Unlikely | Medium | Ownership verification code required | Low |
| Scanner reads a customer's data from an exposed database | Unlikely | High | Count-only requests; no rows downloaded | Low |
| Leak of stored read-only keys | Unlikely | High | Encryption at rest, read-only scope, deletion on removal, breach plan | Low |
| Leak of the results database | Unlikely | Medium | RLS, service key only on servers, provider security, breach plan | Low |

## Conclusion

Remaining risks are low. No need to consult the ICO. Processing can go ahead with the measures above.

## Actions

- [ ] Check redaction against a few real repositories every few months.
- [ ] Confirm 2FA is on for GitHub, Vercel, Supabase, Railway, Stripe, Resend, Sentry, OpenAI and Anthropic.
- [ ] Revisit this DPIA before adding any new AI provider or keeping code longer than one scan.
