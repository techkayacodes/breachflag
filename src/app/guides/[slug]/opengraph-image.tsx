import { OG_SIZE, ogImage } from "@/lib/og";
import { topicBySlug } from "@/lib/topic-guides";

export const alt = "A BreachFlag guide";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return ogImage({ eyebrow: "Guide", title: topicBySlug(slug)?.title ?? "Guides for AI-built apps" });
}
