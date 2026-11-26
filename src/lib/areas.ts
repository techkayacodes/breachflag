// Plain names for the baseline areas, keyed by check ID prefix.
export const AREAS: { prefix: string; name: string }[] = [
  { prefix: "SEC", name: "Security" },
  { prefix: "PRV", name: "Privacy and GDPR" },
  { prefix: "CKS", name: "Cookies and tracking" },
  { prefix: "LGL", name: "Legal pages" },
  { prefix: "PAY", name: "Payments and subscriptions" },
  { prefix: "MKT", name: "Marketing" },
  { prefix: "AIX", name: "AI features" },
  { prefix: "ACC", name: "Accessibility" },
  { prefix: "KID", name: "Children" },
  { prefix: "UGC", name: "User content" },
  { prefix: "IPL", name: "Licences" },
  { prefix: "APP", name: "App stores" },
  { prefix: "SCT", name: "Regulated activities" },
];

export function areaOf(checkId: string): string {
  const prefix = checkId.split("-")[0];
  return AREAS.find((a) => a.prefix === prefix)?.name ?? "Other";
}

export function areaOrder(name: string): number {
  const i = AREAS.findIndex((a) => a.name === name);
  return i === -1 ? AREAS.length : i;
}
