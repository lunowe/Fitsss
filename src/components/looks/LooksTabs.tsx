"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { Plus } from "lucide-react";

import { LargeTitleHeader, SegmentedControl } from "@/components/shell";

export type LooksTab = "saved" | "log" | "inspo" | "trips";

const OPTIONS = [
  { value: "saved" as const, label: "Saved" },
  { value: "log" as const, label: "Log" },
  { value: "inspo" as const, label: "Inspo" },
  { value: "trips" as const, label: "Trips" },
];

/** Where a shelf's "+" goes, and what it is called. */
const ADD: Partial<Record<LooksTab, { href: string; label: string }>> = {
  inspo: { href: "/inspo/new", label: "Add a picture" },
  trips: { href: "/trips/new", label: "Plan a trip" },
};

/**
 * Looks has four shelves: the fits you kept, the ones you wore, the pictures
 * you brought and the trips you packed for. All arrive rendered, so switching
 * costs nothing. The address (`?tab=trips`) is the one source of which shelf
 * shows, so other screens can link to it and Back returns to it.
 */
export function LooksTabs({
  subtitles,
  ...shelves
}: { subtitles: Record<LooksTab, string> } & Record<LooksTab, ReactNode>) {
  const requested = useSearchParams().get("tab");
  const tab: LooksTab = OPTIONS.find((option) => option.value === requested)?.value ?? "saved";

  function change(next: LooksTab) {
    // The native history API keeps Next's router (and `useSearchParams`) in step without a round trip.
    window.history.replaceState(null, "", next === "saved" ? "/looks" : `/looks?tab=${next}`);
  }

  const add = ADD[tab];

  return (
    <>
      <LargeTitleHeader
        title="Looks"
        subtitle={subtitles[tab]}
        trailing={
          add ? (
            <Link
              href={add.href}
              aria-label={add.label}
              className="-mr-2 flex size-11 items-center justify-center text-tint active:opacity-60"
            >
              <Plus size={24} strokeWidth={2} aria-hidden />
            </Link>
          ) : null
        }
      >
        <div className="px-4 pb-2 pt-1">
          <SegmentedControl value={tab} onValueChange={change} options={OPTIONS} label="Saved, log, inspo or trips" />
        </div>
      </LargeTitleHeader>

      {shelves[tab]}
    </>
  );
}
