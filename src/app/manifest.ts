import type { MetadataRoute } from "next";

/**
 * Web Share Target: on Android, "Share → Fitsss" from Pinterest or the gallery
 * posts to /api/share, which turns it into an inspo. `MetadataRoute.Manifest`
 * has no share_target member yet, so the field is merged in as extra keys.
 */
const SHARE_TARGET = {
  share_target: {
    action: "/api/share",
    method: "POST",
    enctype: "multipart/form-data",
    params: {
      title: "title",
      text: "text",
      url: "url",
      files: [{ name: "image", accept: ["image/*"] }],
    },
  },
} as const;

const SHORTCUT_ICON = { src: "/icon-192.png", sizes: "192x192", type: "image/png" };

export default function manifest(): MetadataRoute.Manifest {
  return {
    ...(SHARE_TARGET as unknown as MetadataRoute.Manifest),
    id: "/",
    name: "Fitsss",
    short_name: "Fitsss",
    description: "Put your closet in your pocket, shuffle it, and see what to wear today. No photos needed.",
    categories: ["lifestyle", "fashion"],
    display: "standalone",
    orientation: "portrait",
    start_url: "/today",
    scope: "/",
    // --color-bg, so launching goes straight from splash to screen.
    background_color: "#f2f2f7",
    theme_color: "#f2f2f7",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Shuffle an outfit", short_name: "Mix", url: "/mix", icons: [SHORTCUT_ICON] },
      { name: "What to wear today", short_name: "Today", url: "/today", icons: [SHORTCUT_ICON] },
    ],
  };
}
