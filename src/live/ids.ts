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

/** Code findings the live check can overrule when it finds the thing on the real site. */
export const CLEARABLE_BY_LIVE = ["PRV-01", "LGL-06"];
