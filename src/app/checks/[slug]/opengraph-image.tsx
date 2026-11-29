import { catalogItem } from "@/lib/catalog";
import { guideBySlug } from "@/lib/check-guides";
import { OG_SIZE, ogImage } from "@/lib/og";

export const alt = "A BreachFlag check";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = guideBySlug(slug);
  const item = catalogItem(guide?.id ?? slug.toUpperCase());
  return ogImage({
    eyebrow: item?.pillar === "security" ? "Security check" : "Compliance check",
    title: guide?.title ?? item?.check ?? "Every check BreachFlag runs",
    footer: "What it is, why it matters and how to fix it",
  });
}
