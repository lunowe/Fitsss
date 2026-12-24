"use client";

import { memo, useLayoutEffect, useSyncExternalStore, type CSSProperties } from "react";

import { Silhouette, silhouetteOf } from "@/components/silhouettes";
import type { Block } from "@/domain";

import type { MixEngine } from "./engine";
import { drawingOf, opensAtFront } from "./figure";
import type { ReelId } from "./pick";

const units = (n: number) => `calc(var(--u) * ${n.toFixed(3)})`;

/** One piece on a rail. The engine moves it; React only draws it once. */
const Cell = memo(function Cell({
  engine,
  reel,
  cellKey,
  block,
  split,
}: {
  engine: MixEngine;
  reel: ReelId;
  cellKey: string;
  block: Block;
  /** Drawn as two halves that part in the middle, for jackets worn open. */
  split: boolean;
}) {
  const { w, h, top, bottom, parts } = drawingOf(block);
  const shoes = reel === "shoes";
  const style: CSSProperties = {
    left: `calc(50% - ${units(w / 2)})`,
    width: units(w),
    height: units(h),
    transformOrigin: shoes ? "50% 100%" : `50% ${units(top)}`,
    ...(shoes ? { bottom: units(-bottom) } : { top: units(-top) }),
  };
  const art = silhouetteOf(block);
  return (
    <div ref={(el) => engine.setCell(reel, cellKey, el)} className="absolute will-change-transform" style={style}>
      {split
        ? (["left", "right"] as const).map((side) => (
            <div
              key={side}
              className="absolute inset-y-0 w-1/2 overflow-hidden will-change-transform"
              style={{ [side]: 0, transformOrigin: side === "left" ? "20% 0" : "80% 0" }}
            >
              <Silhouette {...art} width={units(w)} height="100%" className={side === "left" ? "absolute inset-y-0 left-0" : "absolute inset-y-0 right-0"} />
            </div>
          ))
        : // The far shoe of a pair comes first, so the near one covers it.
          parts.map((part, i) => (
            <span
              key={i}
              className="absolute block"
              style={{ left: units(part.x), top: units(part.y), width: units(part.w), height: units(part.h) }}
            >
              <Silhouette {...art} width="100%" height="100%" className="block" />
            </span>
          ))}
    </div>
  );
});

/** Every rail of clothes, stacked like a body. Purely visual. */
export function Reels({ engine }: { engine: MixEngine }) {
  const cells = useSyncExternalStore(engine.subscribe, engine.getCells, engine.getCells);

  // New pieces must be in place before the browser paints them.
  useLayoutEffect(() => {
    engine.paint();
  }, [engine, cells]);

  const row = (id: ReelId, z: string) => (
    <div key={id} ref={(el) => engine.setRow(id, el)} className={`absolute inset-x-0 top-0 h-0 ${z}`}>
      {cells[id].map(({ key, index, pool }) => {
        const block = engine.rails[id][index];
        return (
          <Cell
            key={key}
            engine={engine}
            reel={id}
            cellKey={key}
            block={block}
            split={id === "jacket" && !pool && opensAtFront(block)}
          />
        );
      })}
    </div>
  );

  return (
    <>
      {row("bottom", "z-10")}
      {row("shoes", "z-20")}
      {row("upper", "z-30")}
      {row("jacket", "z-40")}
    </>
  );
}
