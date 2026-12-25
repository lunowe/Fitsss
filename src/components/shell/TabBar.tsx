"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, Shirt, Shuffle, Sun, User } from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/today", label: "Today", Icon: Sun },
  { href: "/closet", label: "Closet", Icon: Shirt },
  { href: "/mix", label: "Mix", Icon: Shuffle },
  { href: "/looks", label: "Looks", Icon: LayoutGrid },
  { href: "/you", label: "You", Icon: User },
] as const;

/** Screens that live under a tab without sharing its path. */
const NESTED: Partial<Record<(typeof TABS)[number]["href"], string[]>> = {
  "/looks": ["/inspo", "/trips", "/week"],
  "/you": ["/styles"],
};

export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-separator bg-card/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
    >
      <ul className="mx-auto flex h-[var(--tabbar-h)] w-full max-w-[480px] items-stretch">
        {TABS.map(({ href, label, Icon }) => {
          const active = [href, ...(NESTED[href] ?? [])].some((path) => pathname === path || pathname.startsWith(`${path}/`));
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-full flex-col items-center justify-center gap-0.5 transition-colors duration-150 active:opacity-70",
                  active ? "text-label" : "text-label-2",
                )}
              >
                <Icon size={24} strokeWidth={active ? 2.4 : 1.75} aria-hidden />
                <span className={cn("text-[11px] leading-3", active ? "font-bold" : "font-medium")}>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
