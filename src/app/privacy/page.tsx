import type { Metadata } from "next";
import { H2, LegalPage, List } from "@/components/legal-page";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Privacy notice | BreachFlag" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy notice">
      <p>
        This notice explains what personal data BreachFlag uses, why, and the
        rights you have. We keep it to the minimum the service needs.
      </p>

      <H2>Who we are</H2>
      <p>
        {BUSINESS.tradingName} is a trading name of {BUSINESS.owner},{" "}
        {BUSINESS.status}. {BUSINESS.owner} is the controller of your personal
        data. We are registered with the Information Commissioner&apos;s Office
        under number {BUSINESS.icoNumber}.
      </p>
      <p>Postal address: {BUSINESS.address}.</p>

      <H2>What we collect</H2>
      <List>
        <li>
          <strong>When you visit the site:</strong> technical information our
          hosting provider processes to deliver and protect the site, such as
          your IP address, browser type and the pages you request.
        </li>
        <li>
          <strong>If you sign in:</strong> you sign in with GitHub, which
          shares your GitHub username, user ID, email address and profile
          picture with us, and we record the date and time you sign in.
        </li>
        <li>
          <strong>If you connect GitHub:</strong> the GitHub account and the
          list of repositories you choose to share. We read the code in a
          repository only when we scan it.
        </li>
        <li>
          <strong>If you run a scan:</strong> the repository and website you
          scan, and the results of the scan.
        </li>
      </List>
      <p>
        We do not use analytics, advertising or tracking tools, and we do not
        sell your data.
      </p>

      <H2>Why we use it and our lawful basis</H2>
      <List>
        <li>
          To run, secure and fix the site: our legitimate interest in providing
          a working, safe service.
        </li>
        <li>
          To give you an account and run the scans you ask for: to perform our
          agreement with you.
        </li>
      </List>

      <H2>Who we share it with</H2>
      <p>We use these providers to run BreachFlag:</p>
      <List>
        <li>Vercel, which hosts the website.</li>
        <li>
          GitHub, which you use to sign in and to share your code with us.
        </li>
        <li>
          Supabase, which provides our database and sign-in. Our database is
          hosted in the UK (London).
        </li>
      </List>
      <p>
        They act on our instructions and may only use your data to provide
        their service to us. We will update this list as we add providers.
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
        <li>
          Account details and scan results: until you delete them or ask us to
          delete your account.
        </li>
        <li>
          Technical logs: for the short period our hosting provider keeps them
          for security and troubleshooting.
        </li>
      </List>

      <H2>Your rights</H2>
      <p>
        You can ask us to give you a copy of your data, correct it, delete it,
        restrict or object to how we use it, or send it to you in a portable
        format. To make a request, write to us at the postal address above. We
        will reply within one month.
      </p>
      <p>
        If you are unhappy with how we handle your data, you can complain to
        the Information Commissioner&apos;s Office at ico.org.uk. We would
        appreciate the chance to put things right first.
      </p>

      <H2>Cookies</H2>
      <p>
        We only set cookies that are strictly necessary. If you sign in, our
        sign-in provider sets cookies that keep you signed in. They are not
        used for tracking, and the site works without them if you never sign
        in. Our fonts are stored on our own servers, so your browser does not
        contact Google when you visit.
      </p>

      <H2>Children</H2>
      <p>
        BreachFlag is a service for people who build and run software. It is
        not aimed at children.
      </p>

      <H2>Changes</H2>
      <p>
        We will update this notice as BreachFlag adds features, and change the
        date at the top when we do.
      </p>
    </LegalPage>
  );
}
