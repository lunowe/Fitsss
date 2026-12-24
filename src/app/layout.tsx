import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import { themeNoFlashScript } from "@/lib/theme";
import "./globals.css";

/** Anybody (OFL), variable in width and weight. Self-hosted so builds stay offline. */
const anybody = localFont({
  src: "./fonts/Anybody.woff2",
  variable: "--font-anybody",
  weight: "100 900",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "50% 150%" }],
});

const DESCRIPTION = "Put your closet in your pocket, shuffle it, and see what to wear today. No photos needed.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3100"),
  title: {
    default: "Fitsss: shuffle your closet",
    template: "%s | Fitsss",
  },
  description: DESCRIPTION,
  openGraph: { type: "website", siteName: "Fitsss", title: "Fitsss: shuffle your closet", description: DESCRIPTION },
  twitter: { card: "summary_large_image" },
  applicationName: "Fitsss",
  appleWebApp: {
    capable: true,
    // "default" keeps dark status-bar text, which is the readable choice over
    // the light (#f2f2f7) grouped background. theme-color tints the bar itself.
    statusBarStyle: "default",
    title: "Fitsss",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f2f7" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anybody.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Applies the stored theme preference before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: themeNoFlashScript }} />
      </head>
      <body className="flex min-h-full flex-col">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
