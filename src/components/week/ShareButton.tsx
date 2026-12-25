"use client";

import type { ComponentProps } from "react";

import { shareEntry } from "./share";

/** Sends a fit's public link. Looks like whatever its caller gives it. */
export function ShareButton({ fit, text, ...props }: { fit: { id: string; name: string }; text: string } & ComponentProps<"button">) {
  return <button type="button" onClick={() => void shareEntry(fit, text)} {...props} />;
}
