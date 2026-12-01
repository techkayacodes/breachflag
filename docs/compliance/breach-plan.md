# Personal data breach plan

A breach is any loss, leak, change or unauthorised access to personal data, whether by attack or by mistake. UK GDPR says: report it to the ICO within 72 hours of finding out, unless it's unlikely to risk anyone's rights; and tell the people affected without delay if the risk is high.

## First hour: contain

1. Write down the time you found out. The 72-hour clock starts now.
2. Stop the leak:
   - Leaked key or secret: rotate it (Supabase service key, Stripe, GitHub App private key and webhook secret, OpenAI, Anthropic, Resend, encryption key for read-only keys).
   - Compromised account: change the password, revoke sessions, check 2FA.
   - Bad code: revert the deploy in Vercel or Railway.
   - Exposed table: fix the RLS policy straight away.
3. Don't delete evidence. Save logs (Vercel, Railway, Supabase, Sentry, GitHub audit log).

## Within 24 hours: assess

Answer these in `breach-log.md` (create it if it doesn't exist; never put the leaked data itself in it):

- What happened and when?
- What data, and how many users?
- Is any of it sensitive (read-only keys, payment info, emails)?
- Is it still happening?
- What's the likely harm (none, inconvenience, fraud, account takeover)?

## Within 72 hours: report if needed

- **Report to the ICO** unless the risk is unlikely: https://ico.org.uk/for-organisations/report-a-breach/ or 0303 123 1113. You can report in stages if you don't know everything yet.
- **Tell affected users** if the risk is high: plain words, what happened, what data, what you've done, what they should do (for example rotate a key), and how to contact you.
- **Tell providers** if their service was involved.
- If users' read-only keys leaked, tell those users to revoke them in Supabase or Stripe, and delete the stored keys.

## Afterwards

- Record every breach in `breach-log.md`, even ones you don't report, with your reasons.
- Fix the cause and add a check to BreachFlag if it's the kind of thing BreachFlag should catch.
- Review this plan.

## Contacts

| Who | How |
|---|---|
| ICO | ico.org.uk/report-a-breach, 0303 123 1113 |
| Supabase support | supabase.com/dashboard/support |
| Vercel support | vercel.com/help |
| Railway support | station.railway.com |
| Stripe support | dashboard.stripe.com/support |
| GitHub security | github.com/contact |
