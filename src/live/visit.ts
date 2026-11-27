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

export type Interactions = {
  /** Elements reached by pressing Tab, and how many showed a visible focus style. */
  focused: number;
  withIndicator: number;
  /** True when Tab reached a consent banner button. */
  bannerReachable: boolean;
  /** Elements that look clickable (pointer cursor) but can't be reached by keyboard. */
  pointerOnly: { count: number; sample: string };
  videos: { track: boolean; autoplay: boolean; controls: boolean; muted: boolean; src: string }[];
};

const CONSENT_BUTTON = /^(accept( all)?( cookies)?|allow( all)?( cookies)?|agree|i agree|reject( all)?( cookies)?|decline( all)?|necessary( cookies)? only|only (necessary|essential)|essential only)$/i;

/** Uses the keyboard on a page and inspects interactive elements and media. */
export async function probeInteractions(context: BrowserContext, url: string): Promise<Interactions | null> {
  const page = await context.newPage();
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 25_000 });
    await settle(page);
    let focused = 0;
    let withIndicator = 0;
    let bannerReachable = false;
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const info = await page
        .evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          if (!el || el === document.body) return null;
          const key = `${el.tagName}|${el.id}|${(el.innerText || el.getAttribute("aria-label") || "").slice(0, 40)}|${Math.round(el.getBoundingClientRect().top)}`;
          const s = getComputedStyle(el);
          const outline = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
          const shadow = s.boxShadow && s.boxShadow !== "none";
          const text = (el.innerText || (el as HTMLInputElement).value || el.getAttribute("aria-label") || "").trim();
          // Compare with the unfocused look: blur, read, refocus.
          const before = `${s.outlineStyle}${s.outlineWidth}${s.boxShadow}${s.borderColor}${s.backgroundColor}${s.textDecorationLine}`;
          el.blur();
          const u = getComputedStyle(el);
          const after = `${u.outlineStyle}${u.outlineWidth}${u.boxShadow}${u.borderColor}${u.backgroundColor}${u.textDecorationLine}`;
          el.focus({ preventScroll: true });
          return { key, visible: outline || Boolean(shadow) || before !== after, text };
        })
        .catch(() => null);
      if (!info || seen.has(info.key)) continue;
      seen.add(info.key);
      focused++;
      if (info.visible) withIndicator++;
      if (CONSENT_BUTTON.test(info.text)) bannerReachable = true;
    }
    const extra = await page
      .evaluate(() => {
        const interactive = "a,button,input,select,textarea,summary,label,[role],[tabindex],[contenteditable]";
        const pointer = [...document.querySelectorAll("div,span,li,img,svg,td,p")].filter((el) => {
          const h = el as HTMLElement;
          if (h.closest(interactive)) return false;
          if (h.tabIndex >= 0) return false;
          const r = h.getBoundingClientRect();
          if (r.width < 8 || r.height < 8) return false;
          if (getComputedStyle(h).cursor !== "pointer") return false;
          const parent = h.parentElement;
          return !parent || getComputedStyle(parent).cursor !== "pointer"; // count the outermost only
        });
        const sample = pointer[0]
          ? `${pointer[0].tagName.toLowerCase()}${pointer[0].id ? `#${pointer[0].id}` : ""}${pointer[0].className && typeof pointer[0].className === "string" ? `.${pointer[0].className.split(/\s+/).slice(0, 2).join(".")}` : ""}`
          : "";
        const videos = [...document.querySelectorAll("video")].map((v) => ({
          track: Boolean(v.querySelector("track[kind=captions], track[kind=subtitles]")),
          autoplay: v.autoplay,
          controls: v.controls,
          muted: v.muted,
          src: (v.currentSrc || v.getAttribute("src") || "").slice(0, 120),
        }));
        return { pointerOnly: { count: pointer.length, sample }, videos };
      })
      .catch(() => ({ pointerOnly: { count: 0, sample: "" }, videos: [] }));
    return { focused, withIndicator, bannerReachable, ...extra };
  } catch {
    return null;
  } finally {
    await page.close();
  }
}
