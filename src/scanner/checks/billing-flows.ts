import type { Check, Finding } from "../types";
import { code } from "./helpers";
import { first, hits, issue, legalText, serverFiles, siteText, uiFiles } from "./kit";
import { detectProfile } from "@/coverage/profile";

// Checkout, subscriptions, pricing claims, business details and email content.

const CHECKOUT_CREATE = /checkout\.sessions\.create\(|subscriptions\.create\(|paymentIntents\.create\(|createCheckout|paddle\.Checkout|lemonsqueezy/i;
const WEBHOOK_PAID = /checkout\.session\.completed|invoice\.paid|payment_intent\.succeeded|order_created|subscription_created/;
const SENDS_EMAIL = /resend\.emails\.send|sendMail\(|sgMail\.send|postmark|mailgun|sendEmail\(|emails\.send/;
const CANCEL_ONLINE = /billingPortal\.sessions\.create|subscriptions\.(cancel|update)\([^)]*(cancel_at_period_end|cancel)|cancelSubscription|customer_portal|\/billing\/portal|manage subscription|cancel (your )?(subscription|plan)/i;
const RENEWAL_WORDS = /(renews?|renewal|auto-?renew|recurring|until (you )?cancel|cancel any ?time|billed (monthly|annually|every))/i;
const RENEWAL_CONSENT = /consent_collection|terms_of_service\s*:\s*["']required["']|(agree|consent)[^<]{0,80}(renew|recurring|subscription)/i;
const TRIAL_NOTICE = /customer\.subscription\.trial_will_end|trial_will_end|trial ends on|your trial (ends|will end)|trial_settings/i;
const RENEWAL_REMINDER = /invoice\.upcoming|upcoming[_ ]renewal|renewal reminder|renews on|subscription_reminder/i;
const COOLING_OFF = /14[- ]day|fourteen days|right to cancel|cooling[- ]off|withdraw(al)? (right|period)/i;
const DIGITAL_WAIVER = /(lose|waive|give up)[a-z ]{0,30}(right to cancel|cancellation right)|access (starts|begins) (immediately|straight away|now)|immediate (access|supply)|start (straight away|immediately|now)[^\n]{0,60}(cancel|refund)/i;
// Stripe Checkout's own required tick box with a custom consent message.
const CHECKOUT_CONSENT = /consent_collection\s*:\s*\{[^}]*terms_of_service\s*:\s*["']required["'][\s\S]{0,400}terms_of_service_acceptance/;
// Business details are often kept in a small config file and rendered from there.
const DETAILS_FILE = /(^|\/)(business|company|site-?config|siteconfig|contact|legal|constants?)\.[cm]?[jt]s$/i;
const AUTO_TAX = /automatic_tax\s*:\s*\{\s*enabled\s*:\s*(true|[a-zA-Z_.()]+)/;
const EXCL_TAX = /(\+\s*vat|excl\.?\s*(vat|tax)|ex\.?\s*vat|plus (vat|tax|fees?)|taxes? (calculated|added) at checkout|\+ fees)/i;
const STRIKE_PRICE = /<(s|del|strike)\b[^>]*>\s*[£$€]\s?\d|line-through[^>]*>\s*[£$€]\s?\d|\bwas\s*[£$€]\s?\d/i;
const LOWEST_30 = /lowest price (in|of) the (last|previous|prior) 30 days|30-day low/i;
const PRETICKED_ADDON = /<input\b[^>]*type=["']checkbox["'][^>]*\b(defaultChecked|checked)\b(?!\s*=\s*\{\s*false\s*\})[^>]*>/gi;
const SURCHARGE = /(card (fee|surcharge)|surcharge for (credit|debit) cards?|\d+(\.\d+)?%\s*(card|payment|processing) fee)/i;
const SUPERLATIVE = /\b(the )?(#1|number one|no\.\s?1|world'?s (best|leading|first)|the best [a-z]+ (app|tool|platform)|industry[- ]leading|market[- ]leading)\b/i;
const SOCIAL_PROOF = /\b(trusted by|used by|join(ed by)?|loved by) (over |more than )?[\d,.]+\s?(k|m|\+)?\s*(users|customers|founders|businesses|teams|people|companies|developers)\b/i;
const AS_SEEN = /\bas (seen|featured) (in|on)\b/i;
const AFFILIATE = /[?&](ref|aff|affiliate|tag|via|partner)=[a-z0-9_-]+|amzn\.to\/|\bamazon\.[a-z.]+\/[^"']*tag=|impact\.com|shareasale|awin1\.com|partnerize/i;
const AD_LABEL = /\b(affiliate|sponsored|ad\b|advert|paid partnership|we may earn|commission)\b/i;
const GREEN = /\b(carbon[- ]neutral|net[- ]zero|eco[- ]friendly|climate[- ]positive|100% (green|sustainable)|planet[- ]friendly|environmentally friendly)\b/i;
const LIFETIME = /\blifetime (deal|access|plan|licen[cs]e)\b/i;
const LIFETIME_DEFINED = /lifetime (means|of the product|of the service)|for as long as (we|the (service|product))|until (the )?(service|product) (is )?(discontinued|shut)/i;
const COMPANY_NO = /\b(company|registration|reg\.?|registered) (no\.?|number)\s*:?\s*\d{6,8}\b|\b(sc|ni|oc)?\d{8}\b[^.]{0,40}registered in (england|scotland|wales|northern ireland)/i;
const LTD = /(©|&copy;|copyright)\s*(\d{4}\s*)?[A-Z][A-Za-z0-9&' -]{1,40} (ltd|limited|llp|plc)\b|\bwe are [A-Z][A-Za-z0-9&' -]{1,40} (ltd|limited|llp|plc)\b|\b[A-Z][A-Za-z0-9&' -]{1,40} (ltd|limited|llp|plc),? (is )?(a company )?registered in/i;
const REGISTERED_OFFICE = /registered (office|address)|registered in (england|scotland|wales|northern ireland)/i;
const ADDRESS = /\b([A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2})\b|\b\d+\s+\w+\s+(street|st|road|rd|avenue|ave|lane|way|drive|court|place)\b/i;
const VAT_REG = /\bvat (reg(istration)?\.? )?(no\.?|number)\s*:?\s*(gb)?\s?\d{9}\b/i;
const IMPRESSUM = /impressum|legal notice|imprint/i;
const SOFT_OPTIN = /(marketing|newsletter|updates|offers|promotions?)[^<]{0,80}(opt[- ]?out|unsubscribe|tick (this|the) box (if you|to) (don't|do not))/i;
const MARKETING_BOX = /type=["']checkbox["'][^>]*>[^<]{0,10}<[^>]*>?[^<]{0,120}(marketing|newsletter|offers|promotions|updates)/i;
const FAKE_SUBJECT = /subject\s*:\s*[`"'](re|fwd|fw)\s*:/i;
const PROMO = /(\d+% off|discount code|limited time offer|sale ends|upgrade now|use code [A-Z0-9]{3,})/i;
const TRANSACTIONAL = /(receipt|invoice|password reset|reset your password|verify your email|confirm your email|order confirmation|magic link|sign in link)/i;
const UNSUB = /unsubscribe|list-unsubscribe|manage (email )?preferences|\{\{\s*unsubscribe/i;
const SMS_BODY = /(messages\.create|sendSms|send_sms|sms\.send)\([^)]{0,400}/gi;
const SUPPRESSION = /(unsubscribed|suppress(ion)?|do_?not_?email|email_?opt_?out|marketing_?consent\s*(=|:)\s*false)/i;

export const billingFlowsCheck: Check = {
  name: "billing-flows",
  ids: [
    "PAY-01", "PAY-02", "PAY-04", "PAY-05", "PAY-07", "PAY-08", "PAY-09", "PAY-10", "PAY-11", "PAY-13", "PAY-16", "PAY-17", "PAY-21", "PAY-23", "PAY-25", "PAY-26", "PAY-27", "PAY-29",
    "LGL-02", "LGL-03", "LGL-04", "LGL-05", "LGL-16",
    "MKT-02", "MKT-07", "MKT-08", "MKT-11", "MKT-13", "MKT-19",
  ],
  run(ctx) {
    const out: Finding[] = [];
    const files = code(ctx);
    const ui = uiFiles(ctx);
    const server = serverFiles(ctx);
    const words = siteText(ctx);
    const terms = legalText(ctx, "terms");
    const profile = detectProfile(ctx);
    const checkout = first(server, CHECKOUT_CREATE) ?? first(files, CHECKOUT_CREATE);
    const pricing = ui.find((f) => /pricing|plans?|checkout|subscribe|upgrade|billing/i.test(f.path));
    const pricingText = pricing ? pricing.content : "";

    if (profile.payments) {
      if (EXCL_TAX.test(words)) {
        const m = first(ui, EXCL_TAX);
        out.push(issue("PAY-01", "Prices shown without tax or fees", "Consumer prices must include VAT and any mandatory fees up front. Adding them later in checkout is drip pricing, banned in the UK since April 2025.", "Show the full price including VAT and fees wherever a price appears to consumers.", m));
      }
      if (pricing && !/cancel/i.test(pricingText)) {
        out.push(issue("PAY-02", "Pricing page doesn't explain the contract", "Before paying, customers must see the main features, total price, how long the contract runs, how it renews and how to cancel.", "Add a short line under each plan: price including VAT, billing period, that it renews until cancelled, and how to cancel.", { file: pricing, index: 0 }));
      }
      if (checkout && !files.some((f) => WEBHOOK_PAID.test(f.content) && SENDS_EMAIL.test(f.content)) && !/receipt_email|invoice_creation\s*:\s*\{\s*enabled\s*:\s*true/.test(files.map((f) => f.content).join("\n"))) {
        out.push(issue("PAY-04", "No purchase confirmation email found", "Customers must get the contract details on a durable medium, usually a confirmation email, after buying. We found no email sent after payment in your code. If you've turned on receipts in your payment provider's settings, that may cover it.", "Send a confirmation email with what they bought, the price, renewal terms and how to cancel, or turn on Stripe's receipt and invoice emails.", checkout));
      }
      if (!COOLING_OFF.test(words + terms)) {
        out.push(issue("PAY-05", "14-day right to cancel not explained", "UK and EU consumers can cancel online purchases within 14 days. For digital content that starts straight away, you need their express consent and acknowledgement that they lose that right.", "Explain the 14-day right in your terms, and at checkout ask customers to agree that access starts now and the right ends once it does.", checkout ?? { path: pricing?.path ?? "package.json" }));
      } else if (
        checkout &&
        !DIGITAL_WAIVER.test(words + terms) &&
        !(CHECKOUT_CONSENT.test(checkout.file.content) && DIGITAL_WAIVER.test(checkout.file.content))
      ) {
        out.push(issue("PAY-05", "No consent to start digital access straight away", "If access starts immediately, customers must expressly agree to that and acknowledge they lose the 14-day right to cancel. Otherwise they can cancel and get a full refund.", "Add an unticked box at checkout: \"I want access now and understand I lose my 14-day right to cancel once it starts.\"", checkout));
      }
      // PAY-16 "was" prices
      const strike = first(ui, STRIKE_PRICE);
      if (strike && !LOWEST_30.test(words)) {
        out.push(issue("PAY-16", "\"Was\" prices shown", "Crossed-out reference prices must be genuine prices you charged. In the EU the reference must be the lowest price from the previous 30 days.", "Only show a \"was\" price you really charged recently, or remove it.", strike));
      }
      // PAY-17 pre-ticked paid add-ons
      for (const f of ui) {
        for (const m of f.content.matchAll(PRETICKED_ADDON)) {
          const near = f.content.slice(Math.max(0, (m.index ?? 0) - 250), (m.index ?? 0) + 250);
          if (/[£$€]\s?\d|add-?on|extra|upgrade|insurance|protection|priority/i.test(near) && !/(marketing|newsletter|consent|terms)/i.test(near)) {
            out.push(issue("PAY-17", "Paid extra is ticked by default", "Adding a paid extra unless the customer unticks it is banned for consumers in the UK and EU.", "Leave every paid add-on unticked so customers choose it themselves.", { file: f, index: m.index ?? 0, match: m[0] }));
            break;
          }
        }
        if (out.some((x) => x.checkId === "PAY-17")) break;
      }
      // PAY-21 tax on sales abroad
      if (checkout && !files.some((f) => AUTO_TAX.test(f.content)) && !/paddle|lemonsqueezy|revenuecat/i.test(JSON.stringify(ctx.packageJson ?? {}))) {
        out.push(issue("PAY-21", "No automatic tax on sales", "Selling digital services to consumers abroad means charging their country's VAT or sales tax, from the first sale in the EU. Your checkout doesn't calculate tax.", "Turn on Stripe Tax (automatic_tax: { enabled: true }) and register for the VAT OSS scheme, or use a merchant of record like Paddle or Lemon Squeezy.", checkout));
      }
      const fee = first(ui, SURCHARGE);
      if (fee) {
        out.push(issue("PAY-23", "Extra fee for paying by card", "Surcharges for paying with a consumer card are banned in the UK and EU.", "Remove the card fee and build the cost into your prices.", fee));
      }
      const life = first(ui, LIFETIME);
      if (life && !LIFETIME_DEFINED.test(words + terms)) {
        out.push(issue("PAY-29", "\"Lifetime\" deal not defined", "If \"lifetime\" isn't defined, customers can reasonably read it as their lifetime, and a shutdown could mean refund claims or a misleading offer.", "Define it in your terms, for example \"for as long as we run the product\", and say what happens if the product closes.", life));
      }
    }

    if (profile.subscriptions) {
      if (pricing && !RENEWAL_WORDS.test(pricingText)) {
        out.push(issue("PAY-07", "Renewal terms not shown before payment", "Customers must see that the plan renews automatically, how often and at what price, before entering card details.", "Add \"Renews every month at £X until you cancel\" next to the subscribe button.", { file: pricing, index: 0 }));
      }
      if (checkout && !files.some((f) => RENEWAL_CONSENT.test(f.content))) {
        out.push(issue("PAY-08", "No separate agreement to auto-renewal", "US auto-renewal laws and the UK's coming subscription rules expect customers to agree to auto-renewal on its own, and you should keep a record.", "Add an unticked box or Stripe's consent_collection, saying the plan renews until cancelled, and store when it was accepted.", checkout));
      }
      if (!files.some((f) => CANCEL_ONLINE.test(f.content))) {
        out.push(issue("PAY-09", "No way to cancel online", "If people can sign up online, they must be able to cancel online just as easily. The US FTC and UK rules both require this.", "Add a cancel button in account settings, or link to Stripe's customer portal.", checkout ?? { path: pricing?.path ?? "package.json" }));
      }
      const annual = /interval\s*:\s*["']year["']|\b(annual|yearly|per year|\/year|\/yr)\b/i.test(files.map((f) => f.content).join("\n"));
      if (annual && !files.some((f) => RENEWAL_REMINDER.test(f.content))) {
        out.push(issue("PAY-11", "No reminder before renewals", "Customers should be reminded before annual or long renewals. Several US states require it, and the UK's 2027 subscription rules will too.", "Turn on Stripe's upcoming renewal emails, or send your own 7 to 30 days before renewal with the date, price and a cancel link.", checkout));
      }
      if (!files.some((f) => RENEWAL_REMINDER.test(f.content))) {
        out.push(issue("PAY-13", "Not ready for the UK subscription rules", "UK subscription rules due in 2027 need a pre-contract summary, reminders before renewals (every 6 months for monthly plans), a cooling-off period at renewal and easy exit. We found no renewal reminders.", "Add a plan summary before checkout, reminder emails before renewals, and one-click cancellation.", checkout));
      }
    }
    if (profile.trials && !files.some((f) => TRIAL_NOTICE.test(f.content))) {
      out.push(issue("PAY-10", "No warning before a free trial turns paid", "Customers should be told the date and price before a trial converts to paid.", "Send an email a few days before the trial ends with the date, price and a cancel link (Stripe's trial_will_end event helps).", checkout));
    }

    // Claims on any site.
    const claim = first(ui, SUPERLATIVE) ?? first(ui, SOCIAL_PROOF) ?? first(ui, AS_SEEN);
    if (claim) {
      out.push(issue("PAY-25", "Marketing claim that needs evidence", "Claims like \"#1\", \"trusted by 10,000 users\" or \"as seen in\" must be true and provable. Unsupported claims are misleading advertising.", "Keep evidence for each claim, or soften it to something you can prove.", claim));
    }
    const aff = first(ui, AFFILIATE);
    if (aff && !AD_LABEL.test(words)) {
      out.push(issue("PAY-26", "Affiliate links not labelled", "Paid or affiliate recommendations must be clearly labelled as advertising.", "Add a clear label such as \"Affiliate link: we may earn a commission\" next to the links.", aff));
    }
    const green = first(ui, GREEN);
    if (green) {
      out.push(issue("PAY-27", "Environmental claim", "Green claims like \"carbon neutral\" must be specific and backed by evidence. The UK's DMCC Act lets the CMA fine up to 10% of turnover.", "Replace it with a specific, provable statement, or remove it.", green));
    }

    // Business details.
    const company = LTD.test(words) || COMPANY_NO.test(words);
    if (company && !(COMPANY_NO.test(words) && REGISTERED_OFFICE.test(words))) {
      out.push(issue("LGL-02", "Company details missing from the site", "UK companies must show their registered name, company number, registered office and where they're registered on their website.", "Add to the footer: \"Acme Ltd, registered in England and Wales, company number 12345678, registered office: [address]\".", { path: ui[0]?.path ?? "package.json" }));
    }
    const details = files.filter((f) => DETAILS_FILE.test(f.path)).map((f) => f.content).join(" ");
    if (!company && profile.payments && !ADDRESS.test(`${words} ${details}`)) {
      out.push(issue("LGL-03", "No owner name or address on the site", "Sole traders using a business name must show their own name and an address for documents, and online sellers must give a geographic address.", "Add your name and a contact address to the footer or contact page. A business address service is fine.", { path: ui[0]?.path ?? "package.json" }));
    }
    if (profile.payments && /(inc(l|luding)?\.? vat|\+ ?vat|plus vat|vat included|vat inclusive)/i.test(words) && !VAT_REG.test(words)) {
      out.push(issue("LGL-04", "VAT mentioned but no VAT number shown", "If you're VAT registered, your VAT number must appear on your site and invoices.", "Show \"VAT number: GB123456789\" in the footer and on invoices. If you're not registered, don't charge or mention VAT.", { path: ui[0]?.path ?? "package.json" }));
    }
    if (profile.germany && !IMPRESSUM.test(words) && !ctx.allPaths.some((p) => /impressum|imprint/i.test(p))) {
      out.push(issue("LGL-05", "No Impressum for German visitors", "Sites aimed at Germany or Austria need an Impressum (legal notice) reachable from every page.", "Add an Impressum page with your name, address, contact details and any registration numbers, and link it in the footer.", { path: ui[0]?.path ?? "package.json" }));
    }
    if (profile.multilingual) {
      const legalPaths = ctx.allPaths.filter((p) => /(privacy|terms|datenschutz|agb|cgu|mentions)/i.test(p));
      const translated = legalPaths.some((p) => /\/(de|fr|es|it|nl|pt|pl)\b|[-_.](de|fr|es|it|nl|pt|pl)\./i.test(p)) || ctx.files.some((f) => /(locales?|i18n|messages)\//.test(f.path) && /privacy|terms/i.test(f.content) && f.content.length > 3000);
      if (!translated) {
        out.push(issue("LGL-16", "Legal pages only in one language", "Your app is translated, but the privacy policy and terms don't seem to be. Consumers should be able to read them in the language you sell in.", "Translate the privacy policy and terms into each language your app offers.", { path: legalPaths[0] ?? "package.json" }));
      }
    }

    // Email and SMS content.
    if (profile.email) {
      const box = first(ui, MARKETING_BOX);
      if (box && SOFT_OPTIN.test(box.file.content)) {
        out.push(issue("MKT-02", "Opt-out wording on a marketing box", "\"Tick if you don't want emails\" isn't valid consent. The soft opt-in only covers existing customers, for similar products, with a clear chance to opt out at sign-up.", "Use an unticked opt-in box for marketing, or rely on soft opt-in only for paying customers with an opt-out at sign-up and in every email.", box));
      }
      const fake = first(files, FAKE_SUBJECT);
      if (fake) {
        out.push(issue("MKT-07", "Email subject pretends to be a reply", "Subject lines starting \"Re:\" or \"Fwd:\" on messages that aren't replies are deceptive under US CAN-SPAM and UK rules.", "Write subject lines that honestly describe the email.", fake));
      }
      const promoInTransactional = files.find((f) => TRANSACTIONAL.test(f.content) && PROMO.test(f.content) && /(email|template|mail)/i.test(f.path));
      if (promoInTransactional) {
        const m = PROMO.exec(promoInTransactional.content)!;
        out.push(issue("MKT-08", "Promotions inside service emails", "Receipts, password resets and other service emails go to people who opted out of marketing. Adding offers turns them into marketing.", "Keep service emails to the service message only.", { file: promoInTransactional, index: m.index, match: m[0] }));
      }
      const templates = files.filter((f) => /(email|newsletter|campaign|broadcast)/i.test(f.path) && /(newsletter|campaign|broadcast|marketing|digest|weekly|announcement)/i.test(f.path + f.content.slice(0, 2000)));
      const noUnsub = templates.find((f) => !UNSUB.test(f.content));
      if (noUnsub) {
        out.push(issue("MKT-11", "Marketing email without an unsubscribe link or sender details", "Every marketing email needs a working unsubscribe and the sender's identity. US law also needs a postal address.", "Add an unsubscribe link and your business name and address to the footer of every marketing email.", { file: noUnsub, index: 0 }));
      }
      if (profile.marketingEmail && !files.some((f) => SUPPRESSION.test(f.content)) && !ctx.files.some((f) => /\.sql$/.test(f.path) && SUPPRESSION.test(f.content))) {
        out.push(issue("MKT-19", "No record of who unsubscribed", "Without a suppression list, people who unsubscribed get added back on the next import.", "Keep a list of unsubscribed addresses (or a marketing consent flag) and check it before every send and import.", { path: "package.json" }));
      }
    }
    if (profile.sms) {
      for (const h of hits(server, SMS_BODY)) {
        if (!/stop/i.test(h.match) && /(promo|offer|sale|discount|news|marketing)/i.test(h.file.content)) {
          out.push(issue("MKT-13", "Marketing texts with no STOP option", "Marketing texts must say how to opt out (\"Reply STOP\"), and US numbers must be registered for business texting.", "Add \"Reply STOP to opt out\" to every marketing text and honour it automatically.", h));
          break;
        }
      }
    }
    return out;
  },
};
