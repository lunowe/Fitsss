import { Silhouette, silhouetteOf } from "@/components/silhouettes";
import type { Block } from "@/domain";
import type { LogFact } from "@/domain/log";

/** What the log says, one counted figure and one sentence at a time. */
export function LogFacts({ facts, blocks }: { facts: LogFact[]; blocks: Block[] }) {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  return (
    <ul className="mx-4 rounded-xl bg-card px-4">
      {facts.map((fact) => {
        const pieces = fact.blockIds
          .map((id) => byId.get(id))
          .filter((block): block is Block => block !== undefined)
          .slice(0, 6);
        return (
          <li key={fact.id} className="flex gap-4 py-4 [&+li]:border-t [&+li]:border-separator">
            <span className="text-display wear-relaxed w-[64px] shrink-0 pt-0.5 text-[36px] tabular-nums">
              {fact.figure}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-body">{fact.text}</p>
              {pieces.length ? (
                <div className="mt-2.5 flex gap-2.5">
                  {pieces.map((block) => (
                    <Silhouette key={block.id} {...silhouetteOf(block)} size={34} />
                  ))}
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
