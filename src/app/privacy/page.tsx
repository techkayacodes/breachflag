import type { Metadata } from "next";
import { H2, LegalPage, List } from "@/components/legal-page";
import { BUSINESS, contactRoute } from "@/lib/business";

export const metadata: Metadata = { title: "Privacy notice | BreachFlag" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy notice">
      <p>
        This notice explains what personal data BreachFlag uses, why, who we
        share it with and the rights you have. We keep it to the minimum the
        service needs.
      </p>

      <H2>Who we are</H2>
      <p>
        {BUSINESS.tradingName} is a trading name of {BUSINESS.owner},{" "}
        {BUSINESS.status}. {BUSINESS.owner} is the controller of your personal
        data. We are registered with the Information Commissioner&apos;s Office
        under number {BUSINESS.icoNumber}.
      </p>
      <p>
        Postal address: {BUSINESS.address}.
        {BUSINESS.email ? ` Email: ${BUSINESS.email}.` : ""}
      </p>

      <H2>What we collect</H2>
      <List>
        <li>
          <strong>When you visit the site:</strong> technical information our
          hosting provider processes to deliver and protect the site, such as
          your IP address, browser type and the pages you request.
        </li>
        <li>
          <strong>When you sign in:</strong> you sign in with GitHub, which
          shares your GitHub username, user ID, email address and profile
          picture with us. We record when you sign in, and when you agreed to
          our terms and which version.
        </li>
        <li>
          <strong>When you connect GitHub:</strong> the GitHub account and the
          list of repositories you choose to share with BreachFlag.
        </li>
        <li>
          <strong>When you run a scan:</strong> we download a copy of the
          repository&apos;s code, scan it, and delete the copy straight
          afterwards, usually within a minute. We keep the results: each issue,
          the file and line it was found in, and a short excerpt. Secrets are
          never stored in full: we keep only their first few characters.
        </li>
        <li>
          <strong>If you add your live site:</strong> its address and a
          verification code. During each scan our scanner visits the site like
          a first-time visitor and records the requests, cookies and page text
          it sees, to produce your report. If your site uses Supabase, we test
          whether its tables can be read with the public key it publishes, by
          asking only for a count of rows. We never download the rows
          themselves.
        </li>
        <li>
          <strong>When you pay:</strong> Stripe collects your card and billing
          details; we never see your full card number. We keep your Stripe
          customer ID, the apps you protect, when Protection starts and ends,
          and when you agreed to it starting straight away.
        </li>
        <li>
          <strong>If you have Protection:</strong> we may email you
          when a code change introduces new issues.
        </li>
      </List>
      <p>
        To understand how the site is used, we use Vercel Web Analytics. It
        counts page views and where visitors came from without cookies or
        anything stored on your device, and it does not identify you or follow
        you across other sites. Signed-in pages are not counted. Vercel discards the information it uses to
        count unique visitors within 24 hours. We do not use advertising or
        tracking tools, and we do not sell or share your data for advertising. We do not use your code or
        your data to train AI models.
      </p>
      <p>
        <strong>The free command-line check</strong> (<code>npx breachflag</code>) runs on your own
        computer. After each scan it sends us anonymous counts: its version, how many issues of each severity
        it found, the IDs of the checks that found something (such as KEY-01), which AI building tool the app
        seems to be made with (such as Lovable), and whether it ran in an AI assistant or CI. It never sends
        your code, file names, repository names or anything about you, and we don&apos;t store the IP address it comes from with the counts (our hosting provider&apos;s request
        logs keep it briefly for security, as for any visit). We use the counts for statistics about common issues. Turn it off with{" "}
        <code>--no-telemetry</code>, <code>DO_NOT_TRACK=1</code> or <code>BREACHFLAG_TELEMETRY=0</code>.
      </p>
      <p>
        We also publish statistics built from all scans, such as how often an issue appears or which building
        tools have which issues. They are counts and percentages only and never identify you or your app.
      </p>

      <H2>Why we use it and our lawful basis</H2>
      <List>
        <li>
          To give you an account, run the scans and fixes you ask for, and take
          payment: to perform our contract with you.
        </li>
        <li>
          To count visits with Vercel Web Analytics and improve the site: our
          legitimate interest in knowing how the site is used, which has very
          little impact on you because it uses no cookies and does not identify
          you.
        </li>
        <li>
          To keep the service secure, prevent misuse and fix problems,
          including error tracking with Sentry: our legitimate interest in
          running a safe, working service.
        </li>
        <li>
          To count anonymous use of the free command-line check and publish
          statistics about common issues: our legitimate interest in improving
          BreachFlag and sharing what we learn. The counts don&apos;t identify
          anyone, and published statistics are only counts and percentages.
        </li>
        <li>
          To keep payment and tax records: to meet our legal obligations.
        </li>
      </List>
      <p>
        We don&apos;t make decisions about you based solely on automated
        processing that have legal or similarly significant effects. Scan
        reports are information for you to act on.
      </p>

      <H2>Who we share it with</H2>
      <p>We use these providers to run BreachFlag:</p>
      <List>
        <li>Vercel, which hosts the website.</li>
        <li>
          Supabase, which provides our database and sign-in. Our database is
          hosted in the UK (London).
        </li>
        <li>GitHub, which you use to sign in and to share your code with us.</li>
        <li>Railway, which runs our scan server.</li>
        <li>Stripe, which handles payments.</li>
        <li>Resend, which sends our emails, if we email you.</li>
        <li>
          Sentry (EU region), which tells us when something on the site or a scan breaks. Error reports
          contain technical details such as the page, browser and error message. Before anything is sent we
          remove cookies, request details, the addresses of signed-in pages and anything identifying you, and
          we never send your code.
        </li>
        <li>
          If you add a read-only connection: Supabase or Stripe, using the
          read-only key you give us. We encrypt the key, only read settings
          (never your customers&apos; data or payments), and delete the key when
          you remove the connection.
        </li>
        <li>
          If you turn on alerts: your browser&apos;s push service (Google, Apple or
          Mozilla) for notifications, and Slack or Discord if you
          connect them. Alerts contain the app name and issue titles, never your
          code.
        </li>
        <li>
          OpenAI (or Anthropic, if OpenAI is unavailable), whose AI model reads
          a summary of your app&apos;s code, pages and policies to judge some
          checks. Neither uses API data to train its models by default. We
          leave out environment files, and remove keys, email addresses and
          phone numbers before sending anything.
        </li>
      </List>
      <p>
        They act on our instructions under data processing terms and may only
        use your data to provide their service to us. We also check your
        app&apos;s open-source packages against Google&apos;s public OSV
        vulnerability database. That sends only package names and versions,
        never personal data. To check public records we also look up your
        site&apos;s domain names, any ICO registration number shown on your
        site, and your app&apos;s App Store and Google Play listings. Stripe also uses payment data as an independent
        controller to prevent fraud and meet its own legal obligations.
      </p>

      <H2>International transfers</H2>
      <p>
        Some of our providers are based in, or support their services from,
        the United States. Where your data leaves the UK, we rely on the
        safeguards UK data protection law allows, such as the UK International
        Data Transfer Addendum or the UK Extension to the EU-US Data Privacy
        Framework.
      </p>

      <H2>How long we keep it</H2>
      <List>
        <li>Copies of your code: deleted as soon as each scan or fix finishes.</li>
        <li>
          Account details, connections and scan results: until you
          delete them or your account.
        </li>
        <li>
          Payment records: six years from the end of the tax year they relate
          to, as UK tax law requires, even if you delete your account.
        </li>
        <li>
          Technical logs: for the short period our providers keep them for
          security and troubleshooting.
        </li>
      </List>

      <H2>Your rights</H2>
      <p>
        You can ask us for a copy of your data, to correct it, delete it,
        restrict or object to how we use it, or send it to you in a portable
        format. You can delete your account and everything linked to it
        yourself at any time from Settings. To make any other request, contact
        us {contactRoute()}. We will reply within one month.
      </p>
      <p>
        If you are unhappy with how we handle your data, you can complain to
        us {contactRoute()}, and we will acknowledge your complaint within 30
        days. You can also complain to the Information Commissioner&apos;s
        Office at ico.org.uk.
      </p>

      <H2>Cookies</H2>
      <p>
        We only set cookies that are strictly necessary. If you sign in, our
        sign-in provider sets cookies that keep you signed in, and we set a
        short-lived cookie while you connect GitHub to keep that step secure.
        If you choose a currency on our prices, we remember that choice in a
        cookie for a year. None are used for tracking. Stripe&apos;s payment pages, which are on
        Stripe&apos;s own website, set their own cookies to prevent fraud. Our
        fonts are stored on our own servers, so your browser does not contact
        Google when you visit.
      </p>

      <H2>Children</H2>
      <p>
        BreachFlag is a service for people who build and run software. It is
        not aimed at children.
      </p>

      <H2>Changes</H2>
      <p>
        We will update this notice as BreachFlag changes, and change the date
        at the top when we do. If a change affects how we use data you&apos;ve
        already given us, we&apos;ll tell you before it takes effect.
      </p>
    </LegalPage>
  );
}
