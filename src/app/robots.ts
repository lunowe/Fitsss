import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/share/site";

/** Shared fits stay crawlable, because their noindex is only seen by a crawler that may look. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/closet", "/today", "/mix", "/looks", "/styles", "/inspo", "/you", "/welcome"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
