import Link from "next/link";

import { FitSheet } from "@/components/outfit";
import { cn } from "@/lib/utils";
import { MIN_DUELS } from "@/domain";
import { recordOf } from "@/lib/week/words";
import type { Standing } from "@/server/week-queries";

/** "Yours, won 6 of 11", "Hugo, won 9 of 14" or, for whoever kept quiet, "Won 5 of 10". */
function detailOf(s: Standing): string {
  const name = s.mine ? "Yours" : s.fit.byline;
  return cap(name ? `${name}, ${recordOf(s)}` : recordOf(s));
}

/** The rank in display type. First place is worn oversized, tenth is slim. */
function Rank({ rank, className }: { rank: number; className?: string }) {
  return (
    <span className={cn("text-display tabular-nums", className)} style={{ fontStretch: `${Math.max(58, 150 - (rank - 1) * 11)}%` }}>
      {rank}
    </span>
  );
}

/** The ten fits people would rather wear. The top three are pictures, the rest a list. */
export function Standings({ standings }: { standings: Standing[] }) {
  const [first, second, third, ...rest] = standings;
  if (!first) {
    return <p className="mt-2 text-callout text-label-2">Nobody has a rank yet. It takes {MIN_DUELS} duels to earn one, so go and judge a few.</p>;
  }
  return (
    <>
      <ol className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4">
        {[first, second, third].flatMap((s) =>
          s ? (
            <li key={s.fit.id} className={s === first ? "col-span-2" : undefined}>
              <Link href={`/f/${s.fit.id}`} className="block transition-transform duration-150 ease-out active:scale-[0.98]">
                <FitSheet pieces={s.fit.pieces} backdrop={s.fit.backdrop} className={s === first ? undefined : "rounded-[20px]"} />
                <span className="mt-2.5 flex items-center gap-2.5 px-1">
                  <Rank rank={s.rank} className={cn("leading-[0.8]", s === first ? "text-[52px]" : "text-[36px]")} />
                  <span className="min-w-0">
                    <span className={cn("block truncate font-semibold", s === first ? "text-headline" : "text-subhead")}>{s.fit.name}</span>
                    <span className="block truncate text-footnote text-label-2">{detailOf(s)}</span>
                  </span>
                </span>
              </Link>
            </li>
          ) : (
            []
          ),
        )}
      </ol>
      {rest.length ? (
        <ol start={4} className="mt-5 overflow-hidden rounded-xl bg-card">
          {rest.map((s, i) => (
            <li key={s.fit.id}>
              <Link href={`/f/${s.fit.id}`} className="block pl-4 transition-colors duration-100 active:bg-fill">
                <div className={cn("flex items-center gap-3 py-2.5 pr-4", i > 0 && "border-t border-separator")}>
                  <Rank rank={s.rank} className="w-10 text-[28px]" />
                  <div className="w-12 shrink-0">
                    <FitSheet pieces={s.fit.pieces} backdrop={s.fit.backdrop} className="rounded-[10px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-headline">{s.fit.name}</p>
                    <p className="truncate text-subhead tabular-nums text-label-2">{detailOf(s)}</p>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ol>
      ) : null}
    </>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
