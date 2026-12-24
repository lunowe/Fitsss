"use client";

import { toast } from "sonner";

import { copyText } from "@/components/share/actions";
import { fitUrl } from "@/lib/share/site";

/** Hands a fit's public link to the phone's share sheet, or to the clipboard where there is none. */
export async function shareEntry(fit: { id: string; name: string }, text: string): Promise<void> {
  const url = fitUrl(fit.id);
  if (navigator.share) {
    try {
      await navigator.share({ title: fit.name, text, url });
      return;
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
    }
  }
  toast((await copyText(url)) ? "Link copied" : "Copying is blocked here. Open the fit and copy its address.");
}
