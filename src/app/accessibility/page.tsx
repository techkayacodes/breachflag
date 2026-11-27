import type { Metadata } from "next";
import { H2, LegalPage, List } from "@/components/legal-page";
import { contactRoute } from "@/lib/business";

export const metadata: Metadata = { title: "Accessibility | BreachFlag" };

export default function AccessibilityPage() {
  return (
    <LegalPage title="Accessibility statement">
      <p>
        We want everyone to be able to use BreachFlag, including people who use
        screen readers, keyboard navigation, magnification or voice control.
      </p>

      <H2>What we aim for</H2>
      <p>
        We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at
        level AA. We check our own pages with the same automated accessibility
        audit BreachFlag runs on your site, and test key journeys with a
        keyboard.
      </p>

      <H2>What you can expect</H2>
      <List>
        <li>Every page works with a keyboard, with a visible focus outline.</li>
        <li>Text meets AA contrast and can be zoomed to 200% without loss.</li>
        <li>Buttons, links and form fields have names screen readers announce.</li>
        <li>Animation is switched off if your device asks for reduced motion.</li>
      </List>

      <H2>Known issues</H2>
      <p>
        Payments happen on Stripe&apos;s own pages, which follow Stripe&apos;s
        accessibility standards rather than ours. GitHub&apos;s sign-in and
        repository screens are run by GitHub.
      </p>

      <H2>Tell us about a problem</H2>
      <p>
        If something doesn&apos;t work for you, or you need information in a
        different format, contact us {contactRoute()}. We&apos;ll reply within
        5 working days and, where we can, fix the problem or help you another
        way.
      </p>
    </LegalPage>
  );
}
