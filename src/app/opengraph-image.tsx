import { OG_SIZE, ogImage } from "@/lib/og";

export const alt = "BreachFlag: your AI-built app works. Now check it's legal and safe.";
export const size = OG_SIZE;
export const contentType = "image/png";

export default function Image() {
  return ogImage({ title: "Your AI-built app works. Now check it's legal and safe." });
}
