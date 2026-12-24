import { sentenceCase } from "@/components/closet/labels";
import { InsetGroup, Row } from "@/components/shell";
import { Silhouette, silhouetteOf } from "@/components/silhouettes";
import { backdropFor, type Block, type InspoAnalysis, type InspoMatch } from "@/domain";

import { coverageLine, matchLine, pieceColorLine, pieceTypeLabel } from "./labels";

/** The pieces seen in the picture, in the order they were listed. */
export function PieceStrip({ analysis }: { analysis: InspoAnalysis }) {
  if (!analysis.pieces.length) return null;

  return (
    <section>
      <h2 className="px-4 text-title-2">In the picture</h2>
      <div className="mt-3 flex gap-3 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {analysis.pieces.map((piece, index) => (
          <div key={`${piece.typeId}-${index}`} className="w-28 shrink-0">
            <div
              className="aspect-[4/5] overflow-hidden rounded-[20px] p-4"
              style={{ backgroundColor: backdropFor([piece.color.hex], `${piece.typeId}${index}`).hex }}
            >
              <Silhouette {...silhouetteOf(piece)} width="100%" height="100%" className="block" title={pieceTypeLabel(piece)} />
            </div>
            <p className="mt-2 truncate px-1 text-subhead font-semibold">{pieceTypeLabel(piece)}</p>
            <p className="truncate px-1 text-footnote text-label-2">
              {piece.confidence < 0.5 ? "Hard to tell" : pieceColorLine(piece)}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The dashed ring that stands in for a piece the closet does not have. */
function GapDot() {
  return (
    <span
      aria-hidden
      className="block size-9 rounded-full border border-dashed border-label-3"
    />
  );
}

/**
 * Every pictured piece against the closet: what it matched, and what is simply
 * missing. Matched rows open the piece.
 */
export function ClosetMatches({
  analysis,
  match,
  blocks,
}: {
  analysis: InspoAnalysis;
  match: InspoMatch;
  blocks: Block[];
}) {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const matchOf = new Map(match.matches.map((entry) => [entry.pieceIndex, entry]));
  const gapOf = new Map(match.gaps.map((gap) => [gap.pieceIndex, gap]));

  return (
    <section>
      <h2 className="px-4 text-title-2">From your closet</h2>
      <p className="mt-0.5 px-4 text-subhead text-label-2">{coverageLine(match.coverage)}</p>
      <div className="mt-3 px-4">
        <InsetGroup>
          {analysis.pieces.map((piece, index) => {
            const matched = matchOf.get(index);
            const block = matched ? byId.get(matched.blockId) : undefined;

            if (matched && block) {
              return (
                <Row
                  key={`match-${index}`}
                  href={`/closet/${block.id}`}
                  leading={
                    <Silhouette
                      {...silhouetteOf(block)}
                      size={36}
                    />
                  }
                  title={sentenceCase(block.label)}
                  subtitle={matchLine(matched.score)}
                />
              );
            }

            const gap = gapOf.get(index);
            return (
              <Row
                key={`gap-${index}`}
                leading={<GapDot />}
                title={sentenceCase(gap?.description ?? `${pieceColorLine(piece)} ${pieceTypeLabel(piece).toLowerCase()}`)}
                subtitle="Not in your closet"
              />
            );
          })}
        </InsetGroup>
      </div>
    </section>
  );
}
