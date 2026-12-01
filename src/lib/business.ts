// Business details shown in the footer and legal pages (UK trading disclosure).
export const BUSINESS = {
  tradingName: "BreachFlag",
  owner: "Thomas Whitehead",
  status: "a sole trader in the United Kingdom",
  address:
    "Lytchett House, 13 Freeland Park, Wareham Road, Poole, Dorset, BH16 6FA, United Kingdom",
  icoNumber: "ZC280425",
  /** Contact email, shown in the footer, legal pages and security.txt. */
  email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "contact@breachflag.com",
  legalUpdated: "30 November 2026",
  /** Recorded with each agreement to the terms. Change when the terms change. */
  termsVersion: "2026-11-30",
};

/** "by email to x or by post to y", or just by post while there's no email. */
export function contactRoute(): string {
  return BUSINESS.email
    ? `by email to ${BUSINESS.email} or by post to the address above`
    : "by post to the address above";
}
