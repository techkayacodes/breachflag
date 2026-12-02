import type { MetadataRoute } from "next";
import { CHECK_GUIDES } from "@/lib/check-guides";
import { TOPIC_GUIDES } from "@/lib/topic-guides";

const PAGES = ["", "/checks", "/guides", "/rule-changes", "/sample-report", "/privacy", "/terms", "/accessibility"];

// Only written-up check pages are listed; the rest are noindex until they get one.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...PAGES,
    ...TOPIC_GUIDES.map((g) => `/guides/${g.slug}`),
    ...CHECK_GUIDES.map((g) => `/checks/${g.slug}`),
  ].map((p) => ({ url: `https://breachflag.com${p}` }));
}
