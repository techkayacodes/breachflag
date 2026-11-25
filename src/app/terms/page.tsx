import type { Metadata } from "next";
import { H2, LegalPage, List } from "@/components/legal-page";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Terms of use | BreachFlag" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms apply when you use BreachFlag. By using the site you agree
        to them.
      </p>

      <H2>Who we are</H2>
      <p>
        {BUSINESS.tradingName} is a trading name of {BUSINESS.owner},{" "}
        {BUSINESS.status}. Postal address: {BUSINESS.address}.
      </p>

      <H2>What BreachFlag does</H2>
      <p>
        BreachFlag runs automated checks on websites, apps and code and reports
        possible compliance issues. Its reports are information to help you,
        not legal advice, and using BreachFlag does not create a lawyer and
        client relationship.
      </p>

      <H2>What a report can and cannot tell you</H2>
      <List>
        <li>
          Automated checks can miss issues, and can flag things that turn out
          to be fine.
        </li>
        <li>
          &quot;No issues found&quot; means none were found in the checks we
          ran. It does not mean your product complies with the law.
        </li>
        <li>
          You remain responsible for your product&apos;s compliance. For
          assurance, or before acting on anything serious, speak to a qualified
          lawyer or compliance professional.
        </li>
        <li>
          Laws and platform rules change. A report reflects our checks on the
          day it was run.
        </li>
      </List>

      <H2>What you can scan</H2>
      <p>
        Only submit websites, apps or code that you own or are authorised to
        test. Do not use BreachFlag to scan anyone else&apos;s product without
        permission, to overload a site, or for any unlawful purpose. We may
        refuse or stop scans that break these terms.
      </p>

      <H2>The service</H2>
      <p>
        BreachFlag is in early development. We provide it as it is, may change
        or pause it, and do not promise it will always be available or free
        of errors.
      </p>

      <H2>Our responsibility to you</H2>
      <p>
        Nothing in these terms limits any liability that the law does not allow
        us to limit, including liability for death or personal injury caused by
        negligence or for fraud. If you use BreachFlag as a consumer, you keep
        all your statutory rights.
      </p>

      <H2>Law</H2>
      <p>
        These terms are governed by the law of England and Wales. If you live
        elsewhere in the UK, you may also bring a claim in your local courts.
      </p>

      <H2>Contact</H2>
      <p>Write to us at the postal address above.</p>
    </LegalPage>
  );
}
