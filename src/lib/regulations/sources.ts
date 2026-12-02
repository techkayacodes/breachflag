// Where the rule changes feed reads from. "official" sources are regulators,
// governments and the app stores themselves. "news" sources are reputable
// outlets used only to corroborate. A feed that fails to load is skipped.
//
// Every published item needs at least one official source plus a second,
// independent source (a different publisher) that says the same thing.

export type FeedSource = { url: string; publisher: string; official: boolean; region: string };

export const FEEDS: FeedSource[] = [
  // UK
  { url: "https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=information-commissioner-s-office", publisher: "ICO", official: true, region: "UK" },
  { url: "https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=competition-and-markets-authority", publisher: "CMA", official: true, region: "UK" },
  { url: "https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=department-for-science-innovation-and-technology", publisher: "DSIT", official: true, region: "UK" },
  { url: "https://www.gov.uk/search/news-and-communications.atom?organisations%5B%5D=ofcom", publisher: "Ofcom", official: true, region: "UK" },
  // EU
  { url: "https://digital-strategy.ec.europa.eu/en/rss.xml", publisher: "European Commission", official: true, region: "EU" },
  { url: "https://www.edpb.europa.eu/feed/news_en", publisher: "EDPB", official: true, region: "EU" },
  // US
  { url: "https://www.ftc.gov/feeds/press-release-consumer-protection.xml", publisher: "FTC", official: true, region: "US" },
  // App stores
  { url: "https://developer.apple.com/news/rss/news.rss", publisher: "Apple", official: true, region: "Global" },
  { url: "https://developer.android.com/static/blog/atom.xml", publisher: "Google Android", official: true, region: "Global" },
  // Reputable news, for corroboration only
  { url: "https://www.euractiv.com/sections/tech/feed/", publisher: "Euractiv", official: false, region: "EU" },
  { url: "https://techcrunch.com/category/government-policy/feed/", publisher: "TechCrunch", official: false, region: "Global" },
  { url: "https://www.theverge.com/rss/policy/index.xml", publisher: "The Verge", official: false, region: "Global" },
  { url: "https://www.theregister.com/headlines.atom", publisher: "The Register", official: false, region: "Global" },
  { url: "https://therecord.media/feed", publisher: "The Record", official: false, region: "Global" },
  { url: "https://9to5google.com/feed/", publisher: "9to5Google", official: false, region: "Global" },
  { url: "https://9to5mac.com/feed/", publisher: "9to5Mac", official: false, region: "Global" },
  { url: "https://feeds.macrumors.com/MacRumors-All", publisher: "MacRumors", official: false, region: "Global" },
];

/** Hosts we'll fetch full pages from: only the feeds' own sites. */
export function trustedHost(url: string): FeedSource | undefined {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return FEEDS.find((f) => {
      const fh = new URL(f.url).hostname.replace(/^www\./, "");
      return host === fh || host.endsWith(`.${fh}`);
    });
  } catch {
    return undefined;
  }
}
