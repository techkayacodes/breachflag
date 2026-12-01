# Legitimate interest assessments

Each use below relies on legitimate interest. For each one: the purpose test (is there a real interest?), the necessity test (is this the least intrusive way?) and the balancing test (do users' interests override ours?).

Last reviewed: 30 November 2026.

## 1. Site analytics (Vercel Web Analytics)

- **Purpose:** know which pages people visit and where they come from, to improve the site and marketing.
- **Necessity:** Vercel Analytics uses no cookies, nothing stored on the device, and a visitor hash discarded within 24 hours. Signed-in pages are not counted. There is no less intrusive way to count visits.
- **Balancing:** the data doesn't identify anyone, isn't used for advertising, and people would expect a website to count visits. Impact: very low.
- **Outcome:** legitimate interest applies. No consent needed under PECR, because nothing is stored on or read from the visitor's device.

## 2. Error reports (Sentry)

- **Purpose:** find and fix things that break, including in scans users paid for.
- **Necessity:** only technical details are sent. Cookies, request details, signed-in page addresses and code are removed before sending (see `src/lib/sentry-options.ts`). Data stays in Sentry's EU region.
- **Balancing:** users benefit directly from fixes. The data is minimal and short-lived. Impact: very low.
- **Outcome:** legitimate interest applies.

## 3. CLI statistics

- **Purpose:** publish statistics about common issues and see which checks are useful.
- **Necessity:** only anonymous counts are sent (version, severities, check IDs, builder, whether it ran in an agent or CI). No code, file names, repository names or IP address is stored. Requests are rate limited using a salted hash that lives only in memory.
- **Balancing:** the data is anonymous, so UK GDPR barely applies once received. Users are told in the CLI output, README and privacy policy, and can turn it off with `--no-telemetry`, `DO_NOT_TRACK=1` or `BREACHFLAG_TELEMETRY=0`. Impact: negligible.
- **Outcome:** legitimate interest applies.

## 4. Security and abuse prevention

- **Purpose:** stop attacks, abuse of free scans and fraud.
- **Necessity:** relies on hosting logs, scan limits and Stripe Radar. Nothing extra is collected for this.
- **Balancing:** users expect a service to protect itself, and it protects their data too. Impact: low.
- **Outcome:** legitimate interest applies.

## Not covered by legitimate interest

Marketing emails are not sent. If that changes, PECR needs consent (or the soft opt-in for existing customers, with an easy unsubscribe in every email). Add a new section here before starting.
