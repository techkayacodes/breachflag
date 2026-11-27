import type { MetadataRoute } from "next";

// Lets people add BreachFlag to their phone's Home Screen, which iPhones need for notifications.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BreachFlag",
    short_name: "BreachFlag",
    description: "Compliance and security checks for apps built with AI.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
