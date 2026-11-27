import type { Pillar } from "./catalog";

// Plain names for the areas, keyed by check ID prefix, in report order.
export const AREAS: { prefix: string; name: string; pillar: Pillar }[] = [
  { prefix: "PRV", name: "Privacy and GDPR", pillar: "compliance" },
  { prefix: "CKS", name: "Cookies and tracking", pillar: "compliance" },
  { prefix: "LGL", name: "Legal pages", pillar: "compliance" },
  { prefix: "PAY", name: "Payments and subscriptions", pillar: "compliance" },
  { prefix: "MKT", name: "Marketing", pillar: "compliance" },
  { prefix: "AIX", name: "AI rules", pillar: "compliance" },
  { prefix: "ACC", name: "Accessibility", pillar: "compliance" },
  { prefix: "KID", name: "Children", pillar: "compliance" },
  { prefix: "UGC", name: "User content", pillar: "compliance" },
  { prefix: "IPL", name: "Licences", pillar: "compliance" },
  { prefix: "APP", name: "App stores", pillar: "compliance" },
  { prefix: "SCT", name: "Regulated activities", pillar: "compliance" },
  { prefix: "SEC", name: "Product security law", pillar: "compliance" },
  { prefix: "DAT", name: "Data exposure", pillar: "security" },
  { prefix: "KEY", name: "Secrets and keys", pillar: "security" },
  { prefix: "AUT", name: "Sign-in and sessions", pillar: "security" },
  { prefix: "CST", name: "Cost abuse", pillar: "security" },
  { prefix: "AIS", name: "AI features", pillar: "security" },
  { prefix: "PMT", name: "Payments", pillar: "security" },
  { prefix: "ABU", name: "Bots and abuse", pillar: "security" },
  { prefix: "SUP", name: "Packages and build", pillar: "security" },
  { prefix: "HST", name: "Site and hosting", pillar: "security" },
  { prefix: "MON", name: "Monitoring and recovery", pillar: "security" },
];

export function areaOf(checkId: string): string {
  const prefix = checkId.split("-")[0];
  return AREAS.find((a) => a.prefix === prefix)?.name ?? "Other";
}

export function areaOrder(name: string): number {
  const i = AREAS.findIndex((a) => a.name === name);
  return i === -1 ? AREAS.length : i;
}
