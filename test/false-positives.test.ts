// Cases found by scanning BreachFlag with itself. Each one was flagged before
// and shouldn't be. Builds small throwaway repos in a temp folder.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { scanRepository } from "../src/scanner";
import { parseIgnore } from "../src/scanner/files";

async function repo(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "bf-fp-"));
  for (const [rel, content] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
    await writeFile(path.join(root, rel), content);
  }
  return root;
}
const ids = async (files: Record<string, string>) => new Set((await scanRepository(await repo(files))).findings.map((f) => f.checkId));
const pkg = JSON.stringify({ name: "app", dependencies: { next: "16.0.0", react: "19.0.0", stripe: "17.0.0" } });

test(".breachflagignore patterns", () => {
  const match = (pattern: string, p: string) => parseIgnore(pattern).some((re) => re.test(p));
  assert.ok(match("src/rules/", "src/rules/"));
  assert.ok(!match("src/rules/", "lib/src/rules/"), "a pattern with a slash is relative to the root");
  assert.ok(match("docs/", "packages/x/docs/"), "a folder name alone matches anywhere");
  assert.ok(match("src/lib/data.json", "src/lib/data.json"));
  assert.ok(!match("src/lib/data.json", "src/lib/data.json.bak"));
  assert.ok(match("*.snap", "a/b/c.snap"));
  assert.ok(match("src/**/fixtures.ts", "src/a/b/fixtures.ts"));
  assert.ok(!match("# comment", "comment"));
});

test(".breachflagignore keeps files out of the scan", async () => {
  const leak = 'const key = "sk_live_' + "a".repeat(24) + '";\n';
  const without = await ids({ "package.json": pkg, "src/rules/example.ts": leak });
  const withIgnore = await ids({ "package.json": pkg, "src/rules/example.ts": leak, ".breachflagignore": "# rules\nsrc/rules/\n" });
  assert.ok(without.has("KEY-01"));
  assert.ok(!withIgnore.has("KEY-01"));
});

test("ACC-02: a label linked to a built id counts", async () => {
  const page = `export function F({ i }) {
  return (<form>
    <label className="sr-only" htmlFor={\`reason-\${i.id}\`}>Why</label>
    <select
      id={\`reason-\${i.id}\`}
      name="reason"
    ><option>x</option></select>
  </form>);
}`;
  assert.ok(!(await ids({ "package.json": pkg, "src/app/page.tsx": page })).has("ACC-02"));
  const bare = `export function F() { return <form><input name="q" placeholder="Search" /></form>; }`;
  assert.ok((await ids({ "package.json": pkg, "src/app/page.tsx": bare })).has("ACC-02"), "still flags a field with no label");
});

test("ACC-07: coloured text and dots next to words aren't colour-only", async () => {
  const ok = `export function F({ error, on }) {
  return (<div>
    {error && <p role="alert" className="text-red-400">{error}</p>}
    <span className={\`h-2 w-2 rounded-full bg-green-500\`} />
    Watched
  </div>);
}`;
  assert.ok(!(await ids({ "package.json": pkg, "src/app/page.tsx": ok })).has("ACC-07"));
  const dot = `export function F() { return <td><span className="h-2 w-2 rounded-full bg-green-500" /></td>; }`;
  assert.ok((await ids({ "package.json": pkg, "src/app/page.tsx": dot })).has("ACC-07"), "still flags a lone dot");
});

test("CST-10: a form field named file isn't an upload", async () => {
  const action = `"use server";\nexport async function save(formData: FormData) { const file = String(formData.get("file") ?? ""); return file; }\n`;
  assert.ok(!(await ids({ "package.json": pkg, "src/app/actions.ts": action })).has("CST-10"));
  const upload = `"use server";\nexport async function save(formData: FormData) { const f = formData.get("file") as File; return f.name; }\n`;
  assert.ok((await ids({ "package.json": pkg, "src/app/actions.ts": upload })).has("CST-10"), "still flags a real upload");
});

test("PAY-05 and LGL-03: Stripe's consent tick box and details kept in a config file count", async () => {
  const terms = `export default function Terms() { return <main><h1>Terms</h1><p>You have a 14-day right to cancel.</p></main>; }`;
  const checkout = (message: string) => `"use server";
import Stripe from "stripe";
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
export async function buy() {
  return stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price: "price_1", quantity: 1 }],
    consent_collection: { terms_of_service: "required" },
    custom_text: { terms_of_service_acceptance: { message: "${message}" } },
    success_url: "https://x.test/ok",
  });
}
`;
  const business = `export const BUSINESS = { owner: "Sam Smith", address: "1 High Street, Poole, BH16 6FA" };\n`;
  const good = await ids({
    "package.json": pkg,
    "src/app/terms/page.tsx": terms,
    "src/app/actions.ts": checkout("I agree to the Terms and ask for access to start straight away. If I cancel within 14 days I can ask for a refund."),
    "src/lib/business.ts": business,
  });
  assert.ok(!good.has("PAY-05"), `got ${[...good].join(", ")}`);
  assert.ok(!good.has("LGL-03"));
  const bad = await ids({ "package.json": pkg, "src/app/terms/page.tsx": terms, "src/app/actions.ts": checkout("I agree to the Terms.") });
  assert.ok(bad.has("PAY-05"), "still flags checkout with no consent to start now");
  assert.ok(bad.has("LGL-03"), "still flags a site with no address");
});
