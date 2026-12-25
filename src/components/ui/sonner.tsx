"use client";

import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";

/** Above the tab bar and the action bar, so a toast never covers the next tap. */
const OFFSET = { bottom: "calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 84px)" };

/** One ink pill at a time. Colours come from tokens, so it follows the app's theme. */
function Toaster(props: ToasterProps) {
  return (
    <Sonner
      position="bottom-center"
      offset={OFFSET}
      // Edge to edge, so a pill centres on the screen; its own width keeps the margin.
      mobileOffset={{ ...OFFSET, left: 0, right: 0 }}
      duration={2500}
      visibleToasts={1}
      style={
        {
          "--normal-bg": "var(--color-ink)",
          "--normal-text": "var(--color-ink-fg)",
          "--normal-border": "transparent",
          "--border-radius": "999px",
        } as CSSProperties
      }
      toastOptions={{ classNames: { toast: "!inset-x-0 !mx-auto !w-fit !max-w-[calc(100vw-32px)] !px-5 !py-3 !text-[15px] !font-medium", actionButton: "!bg-ink-fg !text-ink" } }}
      {...props}
    />
  );
}

export { Toaster };
