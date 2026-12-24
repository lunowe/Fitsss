import Link from "next/link";

import { SetType } from "@/components/share/SetType";
import { getBackdrop } from "@/domain";
import { setType } from "@/lib/share/type";
import { cn } from "@/lib/utils";
import { ordinal } from "@/lib/week/words";
import type { WeekBannerData } from "@/server/week-queries";

import { Cutout } from "./Cutout";

const ACTION = { enter: "Enter a fit", vote: "Judge some fits", in: "You're in" } as const;

/** The challenge in one tap, dressed in this week's paper. Data comes from `getWeekBanner()`. */
export function WeekBanner({ data, className }: { data: WeekBannerData; className?: string }) {
  const paper = getBackdrop(data.backdrop)!;
  const action = data.state === "ranked" ? `You're ${ordinal(data.rank)}` : ACTION[data.state];
  return (
    <Link
      href={data.state === "enter" && data.entries < 2 ? "/week/enter" : "/week"}
      aria-label={`Fit of the week: ${data.title}. ${data.left}. ${action}`}
      className={cn("relative flex items-stretch gap-4 overflow-hidden rounded-3xl p-4 transition-transform duration-150 ease-out active:scale-[0.98]", className)}
      style={{ backgroundColor: paper.hex, color: paper.ink }}
    >
      <span className="block min-w-0 flex-1">
        <span className="block text-subhead font-semibold">Fit of the week</span>
        <span className="@container mt-2.5 block">
          <SetType set={setType(data.title, { width: 100, height: 15, maxLines: 1 })} per={100} label={data.title} />
        </span>
        <span className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            className="flex h-9 shrink-0 items-center rounded-full px-4 text-subhead font-semibold"
            style={{ backgroundColor: paper.ink, color: paper.ink === "#000000" ? "#ffffff" : "#000000" }}
          >
            {action}
          </span>
          <span className="whitespace-nowrap text-subhead">{data.left}</span>
        </span>
      </span>
      {data.pieces ? (
        <Cutout pieces={data.pieces} backdrop={paper.id} className="w-[92px] flex-none" />
      ) : null}
    </Link>
  );
}
