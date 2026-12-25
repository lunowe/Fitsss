import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/**
 * tailwind-merge takes unknown `text-*` classes for colours, so without this
 * `text-footnote text-label-2` loses its size. Every type utility in
 * globals.css has to be listed here.
 */
const twMerge = extendTailwindMerge<"display-face">({
  extend: {
    classGroups: {
      // Its own group: `text-display` is a face, and is usually paired with a size.
      "display-face": ["text-display"],
      "font-size": [
        {
          text: [
            "large-title",
            "title-1",
            "title-2",
            "title-3",
            "headline",
            "body",
            "callout",
            "subhead",
            "footnote",
            "caption",
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
