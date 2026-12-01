import type { Metadata } from "next";
import { H2, LegalPage, List } from "@/components/legal-page";
import { BUSINESS, contactRoute } from "@/lib/business";

export const metadata: Metadata = { title: "Terms of use | BreachFlag" };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use">
      <p>
        These terms apply when you use BreachFlag. By creating an account or
        buying a plan you agree to them. Please read them, especially the parts
        about what a report can tell you and your right to cancel.
      </p>

      <H2>Who we are</H2>
      <p>
        {BUSINESS.tradingName} is a trading name of {BUSINESS.owner},{" "}
        {BUSINESS.status}. Postal address: {BUSINESS.address}.
        {BUSINESS.email ? ` Email: ${BUSINESS.email}.` : ""}
      </p>

      <H2>What BreachFlag does</H2>
      <p>
        BreachFlag runs automated checks on the code and live site
        you give it, and reports possible compliance and security issues. It
        only reads your code and never changes it. Its reports are information to help you, not legal
        advice, and using BreachFlag does not create a lawyer and client
        relationship.
      </p>

      <H2>What a report can and cannot tell you</H2>
      <List>
        <li>Automated checks can miss issues, and can flag things that turn out to be fine.</li>
        <li>
          Some checks are judged by an AI model reading a summary of your code,
          pages and policies. These can be wrong too, and are marked in your
          report.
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
        <li>Laws and platform rules change. A report reflects our checks on the day it was run.</li>
      </List>

      <H2>Your account</H2>
      <p>
        You sign in with GitHub. Keep your GitHub account secure, as anyone who
        can sign in to it can use your BreachFlag account. You must be 18 or
        over to buy a plan.
      </p>

      <H2>What you can scan</H2>
      <p>
        Only connect repositories and add websites that you own or are
        authorised to test. By adding a live site you confirm that, and you
        authorise us to visit it with our scanner and, if it uses Supabase, to
        test whether its tables can be read with its public key. We only count
        rows and never download them. Do not use BreachFlag to test anyone
        else&apos;s product without permission, to overload a site, or for any
        unlawful purpose. We may refuse or stop scans that break these terms.
      </p>

      <H2>Fix prompts</H2>
      <p>
        Each report includes a prompt you can give to your own AI coding tool
        to fix the issues found. BreachFlag never changes your code. The
        changes your tool makes are yours: review them before you publish, and
        scan again to check.
      </p>

      <H2>Plans and prices</H2>
      <List>
        <li>
          <strong>The quick check</strong> (<code>npx breachflag</code>): free.
          It runs on your own computer and checks your code only.
        </li>
        <li>
          <strong>Monitoring:</strong> full scans of the apps you choose,
          including automatic re-scans when your code changes, daily checks and
          alerts, on one subscription. Your first app is £4.99 a month (or £49 a
          year) and each extra app is £3.99 a month (or £39 a year). In the euro
          area it&apos;s €5.99 and €4.99 a month (€59 and €49 a year), in
          Australia A$8.99 and A$6.99 a month (A$89 and A$69 a year), in Canada
          C$7.99 and C$5.99 a month (C$79 and C$59 a year), and everywhere else
          US$5.99 and US$4.99 a month (US$59 and US$49 a year). You can choose
          any of these currencies before you first subscribe, and you pay in the
          currency shown at checkout. When you add an app part-way
          through a billing period, you pay for the rest of that period on your
          next bill; when you remove one, you get a credit for the unused time.
          It renews every month or year on the date you subscribed until you
          cancel.
        </li>
      </List>
      <p>
        Prices include VAT where it applies. Payments are taken by Stripe. We
        will give you at least 30 days&apos; notice by email before we change
        the price of your subscription, and you can cancel before the new price
        applies.
      </p>

      <H2>Cancelling and refunds</H2>
      <List>
        <li>
          <strong>Monitoring:</strong> cancel any time from Settings. You keep
          access until the end of the month or year you&apos;ve paid for, and
          won&apos;t be charged again. If you cancel within 14 days of first
          subscribing, contact us and we&apos;ll refund that first payment in
          full.
        </li>
        <li>
          <strong>If something goes wrong:</strong> if a scan fails or a report
          is faulty because of us, we&apos;ll re-run it or, if we can&apos;t put
          it right, refund you. This doesn&apos;t affect your statutory rights.
        </li>
      </List>
      <p>
        We refund to the payment method you used, within 14 days of agreeing
        the refund.
      </p>

      <H2>The service</H2>
      <p>
        We aim to keep BreachFlag available and working, but we may change,
        improve or pause parts of it, and can&apos;t promise it will always be
        free of errors. If we stop offering a paid feature you&apos;re using,
        we&apos;ll refund any part of your payment for time you can&apos;t use.
      </p>

      <H2>Our responsibility to you</H2>
      <p>
        If you use BreachFlag as a consumer, you keep all your statutory
        rights, and we are responsible for loss that is a foreseeable result of
        our breaking these terms or failing to use reasonable care and skill.
      </p>
      <p>
        If you use BreachFlag for a business, our total liability to you in any
        12 months is limited to the amount you paid us in those 12 months, and
        we are not liable for loss of profit, revenue or data, or for indirect
        losses.
      </p>
      <p>
        Nothing in these terms limits any liability that the law does not allow
        us to limit, including liability for death or personal injury caused by
        negligence, or for fraud.
      </p>

      <H2>Ending your account</H2>
      <p>
        You can delete your account at any time from Settings, which also
        cancels any subscription. We may suspend or close accounts that break
        these terms, and will tell you why unless the law prevents us.
      </p>

      <H2>Changes to these terms</H2>
      <p>
        We may update these terms as BreachFlag changes. For changes that
        affect you, we&apos;ll email you at least 30 days before they take
        effect. If you don&apos;t agree, you can cancel before then.
      </p>

      <H2>Law and disputes</H2>
      <p>
        These terms are governed by the law of England and Wales. If you live
        elsewhere in the UK, you may also bring a claim in your local courts,
        and if you live in the EU you keep the protection of your local
        consumer law. If you have a complaint, contact us first {contactRoute()}
        {" "}and we&apos;ll try to put it right.
      </p>
    </LegalPage>
  );
}
