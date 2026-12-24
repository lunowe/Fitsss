import { Wordmark } from "@/components/brand/Wordmark";
import { FitSheet, type DrawablePiece } from "@/components/outfit/FitSheet";
import { SHEET } from "@/components/outfit/layout";
import { getBackdrop, verdictFor } from "@/domain";
import { STORY, planStory } from "@/lib/share/compose";
import { SITE_HOST } from "@/lib/share/site";
import { inset, scoreStretch } from "@/lib/share/type";
import { cn } from "@/lib/utils";

import { SetType } from "./SetType";

/** Pixels on the 1080-wide card as a share of the preview's width. */
const px = (value: number) => `${(value / STORY.width) * 100}cqw`;

/**
 * The story card in the DOM. `storyCard()` in lib/share/cards.tsx renders the
 * same plan as a PNG; change both together.
 */
export function StoryCard({
  name,
  pieces,
  backdrop,
  score,
  className,
}: {
  name: string;
  pieces: readonly DrawablePiece[];
  backdrop: string;
  score: number;
  className?: string;
}) {
  const paper = getBackdrop(backdrop)!;
  const { title, titleY, sheet } = planStory(name, pieces);
  const wide = scoreStretch(score);
  return (
    <div
      className={cn("@container relative isolate aspect-[9/16] overflow-hidden", className)}
      style={{ backgroundColor: paper.hex, color: paper.ink }}
    >
      <div className="absolute" style={{ left: px(sheet.x), top: px(sheet.y), width: px(SHEET.width * sheet.scale) }}>
        <FitSheet pieces={pieces} backdrop={backdrop} className="overflow-visible rounded-none" />
      </div>
      <div className="absolute" style={{ left: px(STORY.margin), top: px(titleY) }}>
        <SetType set={title} per={STORY.width} label={name} />
      </div>
      <div
        className="absolute flex items-end justify-between font-display"
        style={{ left: px(STORY.margin), right: px(STORY.margin), bottom: px(96), fontWeight: 600 }}
      >
        <div>
          <p style={{ fontSize: px(40), lineHeight: 1.2, marginBottom: px(22) }}>{verdictFor(score)}</p>
          <p
            className="font-black"
            style={{ fontSize: px(216), lineHeight: 0.68, letterSpacing: px(-6), fontStretch: `${wide}%`, marginLeft: `${-inset(String(score), wide)}em` }}
          >
            {score}
          </p>
        </div>
        <div className="flex flex-col items-end">
          <p style={{ fontSize: px(40), lineHeight: 1.2 }}>Would you wear it?</p>
          <p style={{ fontSize: px(92), lineHeight: 0.92, marginTop: px(26) }}>
            <Wordmark />
          </p>
          <p style={{ fontSize: px(32), lineHeight: 1, marginTop: px(10) }}>{SITE_HOST}</p>
        </div>
      </div>
    </div>
  );
}
