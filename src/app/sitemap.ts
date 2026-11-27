import type { MetadataRoute } from "next";

const PAGES = ["", "/checks", "/privacy", "/terms", "/accessibility"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PAGES.map((p) => ({ url: `https://breachflag.com${p}` }));
}
