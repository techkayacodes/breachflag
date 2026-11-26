import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Browser, BrowserContext, Page } from "playwright";
import { hostIsPublic } from "@/lib/url-safety";

// Opens the live site in a real browser as a first-time visitor and records
// what happens: requests, cookies, scripts, links, page text, and an axe
// accessibility audit. Every request is checked so nothing reaches a private
// address, even after a redirect.

export type Visit = {
  url: string;
  ok: boolean;
  requests: string[]; // every requested URL before any consent click
  cookies: { name: string; domain: string; expires: number }[];
  scripts: { url: string; sameOrigin: boolean; integrity: boolean }[];
  bundles: string[]; // text of same-origin scripts (capped)
  links: { href: string; text: string }[];
  text: string; // visible page text (capped)
  html: string; // page HTML (capped)
  consent: { accept: boolean; reject: boolean; settings: boolean; continueWording: boolean };
  axe: { id: string; impact: string | null; nodes: number; target: string; help: string }[];
};

const BLOCKED = new Set(["media", "font"]);

let axeSource: string | undefined;
function axe(): string {
  if (!axeSource) {
    const req = createRequire(import.meta.url);
    axeSource = readFileSync(req.resolve("axe-core/axe.min.js"), "utf8");
  }
  return axeSource;
}

export async function newSafeContext(browser: Browser, allowPrivate = false): Promise<BrowserContext> {
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36 BreachFlag-Scanner/1.0",
    viewport: { width: 1280, height: 900 },
    locale: "en-GB",
    serviceWorkers: "block",
  });
  const hostOk = new Map<string, Promise<boolean>>();
  await context.route("**/*", async (route) => {
    const req = route.request();
    let url: URL;
    try {
      url = new URL(req.url());
    } catch {
      return route.abort();
    }
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (!["http:", "https:"].includes(url.protocol)) return route.abort();
    if (!hostOk.has(url.hostname)) hostOk.set(url.hostname, hostIsPublic(url.hostname, allowPrivate));
    if (!(await hostOk.get(url.hostname))) return route.abort();
    if (BLOCKED.has(req.resourceType()) && !/fonts\.(googleapis|gstatic)\.com/.test(url.hostname)) {
      // Fulfil heavy media quietly: we only need to know it was requested.
      return route.fulfill({ status: 204, body: "" });
    }
    return route.continue();
  });
  return context;
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle", { timeout: 12_000 }).catch(() => undefined);
  await page.waitForTimeout(2500);
}

export async function visitPage(
  context: BrowserContext,
  url: string,
  { audit = true, collectBundles = true }: { audit?: boolean; collectBundles?: boolean } = {},
): Promise<Visit> {
  const page = await context.newPage();
  const requests: string[] = [];
  const bundles: string[] = [];
  let bundleBytes = 0;
  const origin = new URL(url).origin;
  page.on("request", (r) => requests.push(r.url()));
  page.on("response", async (res) => {
    if (!collectBundles || bundleBytes > 15_000_000) return;
    const u = res.url();
    if (res.request().resourceType() !== "script" || !u.startsWith(origin)) return;
    try {
      const body = await res.text();
      bundleBytes += body.length;
      bundles.push(body);
    } catch {
      // ignore unreadable bodies
    }
  });

  let ok = false;
  try {
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25_000 });
    ok = Boolean(res && res.status() < 400);
    await settle(page);
  } catch {
    ok = false;
  }

  const data = await page
    .evaluate(() => {
      const text = (document.body?.innerText ?? "").slice(0, 60_000);
      const links = [...document.querySelectorAll("a[href]")].slice(0, 400).map((a) => ({
        href: (a as HTMLAnchorElement).href,
        text: ((a as HTMLElement).innerText || a.getAttribute("aria-label") || "").trim().slice(0, 80),
      }));
      const scripts = [...document.querySelectorAll("script[src]")].map((s) => ({
        url: (s as HTMLScriptElement).src,
        integrity: Boolean(s.getAttribute("integrity")),
      }));
      const clickables = [...document.querySelectorAll("button, a, [role=button], input[type=button], input[type=submit]")]
        .filter((el) => {
          const r = (el as HTMLElement).getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        })
        .map((el) => ((el as HTMLElement).innerText || (el as HTMLInputElement).value || el.getAttribute("aria-label") || "").trim().toLowerCase())
        .filter((t) => t.length > 0 && t.length < 40);
      return { text, links, scripts, clickables, html: document.documentElement.outerHTML.slice(0, 400_000) };
    })
    .catch(() => ({ text: "", links: [], scripts: [], clickables: [] as string[], html: "" }));

  const has = (re: RegExp) => data.clickables.some((t) => re.test(t));
  const consent = {
    accept: has(/^(accept( all)?( cookies)?|allow( all)?( cookies)?|agree|i agree|got it|ok(ay)?|accept & close)$/),
    reject: has(/^(reject( all)?( cookies)?|decline( all)?|deny|refuse|necessary( cookies)? only|only (necessary|essential)|essential only|use necessary cookies only)$/),
    settings: has(/(cookie (settings|preferences)|manage (cookies|preferences)|customi[sz]e|privacy settings|your privacy choices)/),
    continueWording: /by (continuing to (use|browse)|using this (site|website))[^.]{0,60}(agree|accept|consent)/i.test(data.text),
  };

  let axeResults: Visit["axe"] = [];
  if (audit && ok) {
    try {
      await page.addScriptTag({ content: axe() });
      axeResults = await page.evaluate(async () => {
        // @ts-expect-error axe is injected above
        const r = await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
          resultTypes: ["violations"],
        });
        return r.violations.map((v: { id: string; impact: string | null; help: string; nodes: { target: string[] }[] }) => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: v.nodes.length,
          target: String(v.nodes[0]?.target?.[0] ?? ""),
        }));
      });
    } catch {
      axeResults = [];
    }
  }

  const cookies = (await context.cookies()).map((c) => ({ name: c.name, domain: c.domain, expires: c.expires }));
  await page.close();
  return {
    url,
    ok,
    requests,
    cookies,
    scripts: data.scripts.map((s) => ({ ...s, sameOrigin: s.url.startsWith(origin) })),
    bundles,
    links: data.links,
    text: data.text,
    html: data.html,
    consent,
    axe: axeResults,
  };
}

/** Clicks the consent banner's reject button, then reloads and records requests. */
export async function visitAfterReject(context: BrowserContext, url: string): Promise<string[] | null> {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25_000 });
    await settle(page);
    const reject = page
      .getByRole("button", {
        name: /^(reject( all)?( cookies)?|decline( all)?|deny|refuse|necessary( cookies)? only|only (necessary|essential)|essential only|use necessary cookies only)$/i,
      })
      .first();
    if (!(await reject.isVisible().catch(() => false))) return null;
    await reject.click({ timeout: 5000 });
    await page.waitForTimeout(1000);
    const after: string[] = [];
    page.on("request", (r) => after.push(r.url()));
    await page.reload({ waitUntil: "domcontentloaded", timeout: 25_000 });
    await settle(page);
    return after;
  } catch {
    return null;
  } finally {
    await page.close();
  }
}
