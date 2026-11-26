import type { Check, Finding } from "../types";
import { anyIn, at, code, findIn, hasDep } from "./helpers";

// Sign-up terms, payments, marketing email and AI licence checks.

const SIGNUP = /\b(signUp|createUserWithEmailAndPassword|auth\.signup|registerUser|SignUp\b|<SignUp)/;
const URGENCY =
  /["'`>]\s*[^"'`<]{0,40}\b(\d+\s+(people|others|users) (are )?(viewing|looking at|watching) (this|now)|only \d+ (left|remaining) in stock|(offer|deal|sale|price) ends in|hurry[,!]|selling fast|last chance[,!]?)/i;

const MARKETING_WORDS = /\b(newsletter|promo(tion|tional)?|special offer|discount|% off|sale ends|weekly digest|product updates|announcement|we miss you|come back)\b/i;
const EMAIL_SENDERS = /\b(resend\.emails\.send|sgMail\.send|@sendgrid\/mail|nodemailer|createTransport|postmark|ServerClient\(|mailgun|sendEmail\(|SESClient|SendEmailCommand|@react-email\/|loops\.sendTransactionalEmail|brevo|sendinblue)\b/;

const NON_COMMERCIAL_MODELS: { name: string; pattern: RegExp }[] = [
  { name: "FLUX.1 [dev]", pattern: /black-forest-labs\/flux(\.1)?-dev|flux-dev\b/i },
  { name: "Stable Video Diffusion", pattern: /stable-video-diffusion/i },
  { name: "MusicGen", pattern: /facebook\/musicgen|musicgen-(small|medium|large|melody)/i },
  { name: "XTTS", pattern: /coqui\/XTTS|xtts_v2|xtts-v2/i },
  { name: "Command R (CC BY-NC)", pattern: /CohereForAI\/c4ai-command-r|CohereLabs\/c4ai/i },
  { name: "a CC BY-NC model", pattern: /cc-by-nc/i },
];

export const commerceCheck: Check = {
  name: "commerce",
  ids: ["LGL-07", "PAY-03", "PAY-14", "PAY-22", "MKT-04", "MKT-06", "MKT-15", "AIX-21"],
  run(ctx) {
    const findings: Finding[] = [];
    const files = code(ctx);

    // LGL-07: sign-up without agreeing to the terms, or no record of it.
    const signup = findIn(files, SIGNUP);
    if (signup) {
      const asksAgreement = anyIn(
        files,
        /(by (signing up|creating an account|continuing|clicking)[^<"'`]{0,80}(agree|accept)|i (agree|accept)[^<"'`]{0,40}terms|agree to (our|the) terms)/i,
      );
      const recordsIt = anyIn(files, /terms_?(accepted|version|agreed)|accepted_?terms|tos_?(accepted|version)/i);
      if (!asksAgreement || !recordsIt) {
        findings.push(
          at(
            {
              checkId: "LGL-07",
              severity: "med",
              title: !asksAgreement ? "Users never agree to your terms" : "No record of which terms users accepted",
              detail: !asksAgreement
                ? "People can sign up without seeing a line like \"By signing up you agree to our Terms\". Terms nobody agreed to are hard to rely on if there's a dispute."
                : "Sign-up mentions your terms, but we found nothing that saves which version each person accepted and when. Without that, it's hard to prove they agreed.",
              fix: "Add \"By creating an account you agree to our Terms and Privacy Policy\" with links next to the sign-up button, and save the date and terms version on the user's record.",
            },
            signup,
          ),
        );
      }
    }

    // PAY-03: the final payment button doesn't say it means paying.
    const elements = files.filter((f) => /\b(PaymentElement|CardElement|confirmPayment|confirmCardPayment)\b/.test(f.content));
    for (const f of elements) {
      const buttons = [...f.content.matchAll(/<button\b[^>]*type=["']submit["'][^>]*>([\s\S]{0,80}?)<\/button>/gi)];
      const vague = buttons.find((b) => /^\s*(continue|next|submit|start|proceed|confirm|done|go)\s*$/i.test(b[1].replace(/\{[^}]*\}/g, "").trim()));
      if (vague) {
        findings.push(
          at(
            {
              checkId: "PAY-03",
              severity: "med",
              title: "Payment button doesn't say it means paying",
              detail: `The button that takes payment says "${vague[1].trim()}". UK and EU law require the final button to make clear the customer is committing to pay.`,
              fix: 'Label it "Pay now", "Buy now", "Subscribe" or "Place order with obligation to pay", ideally with the amount.',
            },
            { file: f, index: vague.index ?? 0, match: vague[0] },
          ),
        );
        break;
      }
    }

    // PAY-14: fake urgency messages.
    const urgency = findIn(files, URGENCY);
    const fakeTimer = findIn(files, /(countdown|timer)[\s\S]{0,200}Date\.now\(\)\s*\+\s*\d/i);
    const pressure = urgency ?? fakeTimer;
    if (pressure) {
      findings.push(
        at(
          {
            checkId: "PAY-14",
            severity: "high",
            title: "Urgency message that may be fake",
            detail:
              "We found wording or a timer designed to rush people, such as stock or viewer counts or a countdown that starts afresh for each visitor. If it isn't strictly true, it's a banned practice in the UK and EU, with fines of up to 10% of turnover in the UK.",
            fix: "Only show urgency that's real: a sale that genuinely ends at a fixed time, or stock numbers read from your actual inventory. Otherwise remove it.",
          },
          pressure,
        ),
      );
    }

    // PAY-22: old Stripe card APIs without strong customer authentication.
    const legacy = findIn(files, /\bstripe\.charges\.create\(|\bstripe\.createToken\(|\bstripe\.tokens\.create\(|Stripe\.card\.createToken/);
    if (legacy) {
      findings.push(
        at(
          {
            checkId: "PAY-22",
            severity: "med",
            title: "Card payments use Stripe's old Charges API",
            detail:
              "This API doesn't support 3D Secure, which banks require for most UK and EU card payments. Payments will be declined or fail later.",
            fix: "Switch to Stripe Checkout or the Payment Intents API with the Payment Element. Both handle 3D Secure for you.",
          },
          legacy,
        ),
      );
    }

    // MKT-04, MKT-06, MKT-15: marketing emails missing required parts.
    const senders = ctx.files.filter(
      (f) => EMAIL_SENDERS.test(f.content) || /(^|\/)(emails?|templates\/email)\//i.test(f.path),
    );
    const marketing = senders.filter((f) => MARKETING_WORDS.test(f.content));
    if (marketing.length > 0) {
      const all = marketing.map((f) => f.content).join("\n");
      const first = marketing[0];
      if (!/unsubscribe/i.test(all)) {
        findings.push({
          checkId: "MKT-04",
          severity: "high",
          title: "Marketing emails have no unsubscribe link",
          detail: `${first.path} sends what looks like marketing email, and we found no unsubscribe link. UK, EU and US law all require an easy way to opt out.`,
          fix: "Add a one-click unsubscribe link to every marketing email that works without signing in, and stop sending within days of a request.",
          file: first.path,
        });
      }
      if (!/List-Unsubscribe/i.test(all)) {
        findings.push({
          checkId: "MKT-15",
          severity: "med",
          title: "No one-click unsubscribe header",
          detail:
            "Gmail and Yahoo require bulk senders to include a List-Unsubscribe header so people can unsubscribe from the inbox. Without it, your emails are more likely to land in spam.",
          fix: "Add List-Unsubscribe and List-Unsubscribe-Post: List-Unsubscribe=One-Click headers to marketing emails. Most email providers have a setting for this.",
          file: first.path,
        });
      }
      if (!/\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}|\d{5}(-\d{4})?)\b|\b(street|road|avenue|suite|unit|lane|po box)\b/i.test(all)) {
        findings.push({
          checkId: "MKT-06",
          severity: "med",
          title: "No postal address in marketing emails",
          detail:
            "We couldn't find a postal address in your marketing email templates. US law requires one in every commercial email, and UK rules expect you to say who's sending.",
          fix: "Add your business name and postal address to the email footer. A PO box or registered mailbox address is fine.",
          file: first.path,
        });
      }
    }

    // AIX-21: AI models with non-commercial licences.
    const nc = NON_COMMERCIAL_MODELS.find((m) => files.some((f) => m.pattern.test(f.content)));
    if (nc && (hasDep(ctx, "stripe", "@stripe/stripe-js") || anyIn(files, /\b(pricing|subscribe|checkout)\b/i))) {
      findings.push({
        checkId: "AIX-21",
        severity: "med",
        title: `${nc.name} used in a paid product`,
        detail: `Your code uses ${nc.name}, which is licensed for non-commercial use only. Using it in an app you charge for can breach the licence.`,
        fix: "Switch to a model with a commercial licence, use the provider's paid commercial API, or get a commercial licence from the model's owner.",
      });
    }

    return findings;
  },
};
