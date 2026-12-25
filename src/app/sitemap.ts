import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/share/site";

/** Only the pages meant to be found. Shared fits are noindex on purpose. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/register`, changeFrequency: "yearly", priority: 0.5 },
  ];
}
