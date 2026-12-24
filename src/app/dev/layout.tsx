import type { ReactNode } from "react";
import { notFound } from "next/navigation";

/** Galleries for working on the app. They do not exist in production. */
export default function DevLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
