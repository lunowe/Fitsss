import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Heading above a grouped card. */
export function GroupTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn("mb-2 px-4 text-subhead font-semibold text-label-2", className)}>{children}</h2>;
}
