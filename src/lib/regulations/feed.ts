// Small, dependency-free readers for RSS and Atom feeds and HTML pages.
// Everything read here is untrusted text: it only ever becomes data for the
// AI to summarise and check, never instructions.

export type FeedItem = {
  title: string;
  url: string;
  published: string | null;
  snippet: string;
  /** The fullest text the feed itself carries (often the whole post). */
  content: string;
};

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, "&");

const tag = (block: string, name: string): string | null => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]).trim() : null;
};

export function htmlToText(html: string): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

/** Reads RSS 2.0 <item>s or Atom <entry>s. */
export function parseFeed(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) ?? xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  for (const b of blocks) {
    const title = htmlToText(tag(b, "title") ?? "");
    let url = tag(b, "link") ?? "";
    if (!/^https?:\/\//.test(url)) {
      const alt = b.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["']/i) ?? b.match(/<link[^>]*href=["']([^"']+)["']/i);
      url = alt ? decode(alt[1]) : "";
    }
    const published = tag(b, "pubDate") ?? tag(b, "published") ?? tag(b, "updated") ?? tag(b, "dc:date");
    const snippet = htmlToText(tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content") ?? "").slice(0, 500);
    const full = [tag(b, "content:encoded"), tag(b, "content"), tag(b, "description"), tag(b, "summary")]
      .map((x) => htmlToText(x ?? ""))
      .sort((a, z) => z.length - a.length)[0];
    if (title && /^https?:\/\//.test(url)) items.push({ title: title.slice(0, 300), url, published, snippet, content: full.slice(0, 12_000) });
  }
  return items;
}

/** True when the item was published within `days` of `now` (items without a date are kept). */
export function isRecent(item: FeedItem, now: Date, days: number): boolean {
  if (!item.published) return true;
  const t = Date.parse(item.published);
  if (Number.isNaN(t)) return true;
  return now.getTime() - t <= days * 86_400_000 && t <= now.getTime() + 86_400_000;
}

/** The readable part of a page: <article> or <main> when there is one, otherwise the whole body. */
export function mainText(html: string): string {
  const pick = html.match(/<article[\s>][\s\S]*?<\/article>/i)?.[0] ?? html.match(/<main[\s>][\s\S]*?<\/main>/i)?.[0] ?? html;
  const text = htmlToText(pick);
  return text.length >= 400 || pick === html ? text : htmlToText(html);
}
