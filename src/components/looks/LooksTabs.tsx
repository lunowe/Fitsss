"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Plus } from "lucide-react";

import { LargeTitleHeader, SegmentedControl } from "@/components/shell";

export type LooksTab = "saved" | "log" | "inspo";

const OPTIONS = [
  { value: "saved" as const, label: "Saved" },
  { value: "log" as const, label: "Log" },
  { value: "inspo" as const, label: "Inspo" },
];

/**
 * Looks has three shelves: the fits you kept, the ones you wore, and the
 * pictures you brought. All three arrive rendered, so switching costs nothing;
 * the address follows along so Back returns to the same shelf.
 */
export function LooksTabs({
  initialTab,
  subtitles,
  saved,
  log,
  inspo,
}: {
  initialTab: LooksTab;
  subtitles: Record<LooksTab, string>;
  saved: ReactNode;
  log: ReactNode;
  inspo: ReactNode;
}) {
  const [tab, setTab] = useState(initialTab);

  function change(next: LooksTab) {
    setTab(next);
    window.history.replaceState(null, "", next === "saved" ? "/looks" : `/looks?tab=${next}`);
  }

  return (
    <>
      <LargeTitleHeader
        title="Looks"
        subtitle={subtitles[tab]}
        trailing={
          tab === "inspo" ? (
            <Link
              href="/inspo/new"
              aria-label="Add a picture"
              className="-mr-2 flex size-11 items-center justify-center text-tint active:opacity-60"
            >
              <Plus size={24} strokeWidth={2} aria-hidden />
            </Link>
          ) : null
        }
      >
        <div className="px-4 pb-2 pt-1">
          <SegmentedControl value={tab} onValueChange={change} options={OPTIONS} label="Saved, log or inspo" />
        </div>
      </LargeTitleHeader>

      {{ saved, log, inspo }[tab]}
    </>
  );
}
