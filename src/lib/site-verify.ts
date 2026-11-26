import { safeFetch } from "./url-safety";

export const VERIFY_FILE = "breachflag-verify.txt";

/**
 * Proves the user controls a site: the token must be served at
 * /breachflag-verify.txt, or in a <meta name="breachflag-verification"> tag
 * on the homepage. Only the token's owner can put it there.
 */
export async function verifySite(siteUrl: string, token: string, allowPrivate = false): Promise<boolean> {
  const site = new URL(siteUrl);
  try {
    const res = await safeFetch(new URL(`/${VERIFY_FILE}`, site).href, { allowPrivate, timeoutMs: 8000 });
    if (res.ok) {
      const body = (await res.text()).slice(0, 2000);
      if (body.includes(token) && !/<html/i.test(body)) return true;
    }
  } catch {
    // fall through to the meta tag
  }
  try {
    const res = await safeFetch(site.href, { allowPrivate, timeoutMs: 8000 });
    if (!res.ok) return false;
    const html = (await res.text()).slice(0, 300_000);
    const tag = /<meta[^>]+name=["']breachflag-verification["'][^>]*>/i.exec(html)?.[0] ?? "";
    return tag.includes(token);
  } catch {
    return false;
  }
}
