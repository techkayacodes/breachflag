import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

// Blocks requests to private, loopback and cloud-metadata addresses, so the
// scanner can't be pointed at our own servers or internal networks (SSRF).

function isPrivateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

function isPrivateV6(ip: string): boolean {
  const v = ip.toLowerCase();
  if (v === "::1" || v === "::") return true;
  if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
  return mapped ? isPrivateV4(mapped[1]) : false;
}

export function isPrivateAddress(ip: string): boolean {
  return isIP(ip) === 6 ? isPrivateV6(ip) : isPrivateV4(ip);
}

/** Normalises what a user typed into an https URL, or returns null. */
export function normaliseSiteUrl(input: string): URL | null {
  let raw = input.trim();
  if (!raw) return null;
  if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password) return null;
    if (!url.hostname.includes(".") || isIP(url.hostname)) return null;
    if (/\.(local|internal|localhost|lan|home|corp)$/i.test(url.hostname)) return null;
    url.hash = "";
    url.search = "";
    url.pathname = "/";
    return url;
  } catch {
    return null;
  }
}

/** True if every address the host resolves to is public. */
export async function hostIsPublic(hostname: string, allowPrivate = false): Promise<boolean> {
  if (allowPrivate) return true;
  if (isIP(hostname)) return !isPrivateAddress(hostname);
  try {
    const addrs = await lookup(hostname, { all: true });
    return addrs.length > 0 && addrs.every((a) => !isPrivateAddress(a.address));
  } catch {
    return false;
  }
}

/**
 * fetch() that refuses private addresses, follows at most 3 redirects
 * (checking each hop) unless redirect is "manual", and gives up after a timeout.
 */
export async function safeFetch(
  url: string,
  init: RequestInit & { allowPrivate?: boolean; timeoutMs?: number } = {},
): Promise<Response> {
  const { allowPrivate = false, timeoutMs = 10_000, ...rest } = init;
  let current = new URL(url);
  for (let hop = 0; hop <= 3; hop++) {
    if (!["http:", "https:"].includes(current.protocol)) throw new Error("UNSAFE_URL");
    if (!(await hostIsPublic(current.hostname, allowPrivate))) throw new Error("UNSAFE_URL");
    const res = await fetch(current, {
      ...rest,
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
      headers: { "User-Agent": "BreachFlag-Scanner/1.0 (+https://breachflag.com)", ...rest.headers },
    });
    const location = res.headers.get("location");
    // A caller asking for "manual" wants to see the redirect itself, not where it leads.
    if (rest.redirect === "manual") return res;
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current);
      continue;
    }
    return res;
  }
  throw new Error("TOO_MANY_REDIRECTS");
}
