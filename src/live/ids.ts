// Checks a verified live site. Every baseline ID this can report is listed
// so the report can say how many checks ran.
export const LIVE_CHECK_IDS = [
  "SEC-01", "SEC-02", "SEC-09", "SEC-10", "SEC-12", "SEC-14", "SEC-15", "SEC-17", "SEC-28", "SEC-32",
  "CKS-01", "CKS-02", "CKS-03", "CKS-04", "CKS-06", "CKS-09", "CKS-10", "CKS-15", "CKS-20",
  "PRV-01", "PRV-03", "PRV-29", "PRV-33",
  "LGL-01", "LGL-06", "LGL-10", "LGL-12", "LGL-14", "LGL-17", "LGL-18",
  "PAY-14", "PAY-18", "MKT-14",
  "ACC-01", "ACC-02", "ACC-03", "ACC-06", "ACC-10", "ACC-11", "ACC-15", "ACC-20", "ACC-21",
];

/**
 * Text checks from the code scanner that also run on the live pages, for
 * policies, terms and pricing hosted outside the code (Termly, Notion, a CMS).
 */
export const LIVE_TEXT_IDS = [
  "PRV-02", "PRV-09", "PRV-10", "PRV-12", "PRV-14", "PRV-15", "PRV-23", "PRV-36", "PRV-38", "KID-04", "SCT-03",
  "LGL-08", "LGL-09", "LGL-11", "LGL-13", "UGC-05", "UGC-08", "UGC-14", "UGC-17", "PAY-20",
  "PAY-01", "PAY-05", "PAY-07", "PAY-16", "PAY-23", "PAY-25", "PAY-26", "PAY-27", "PAY-29",
  "LGL-02", "LGL-03", "LGL-04", "LGL-05",
];

/** Checks the live visit can run when the right pages exist. */
export const LIVE_EXTRA_IDS = ["KEY-03", "ABU-08", "CKS-25", "ACC-04", "ACC-05", "ACC-09", "ACC-13", "ACC-17", "PAY-06", "PAY-30", "PRV-31"];

/** Code findings the live check can overrule when it finds the thing on the real site. */
export const CLEARABLE_BY_LIVE = ["PRV-01", "LGL-06"];
