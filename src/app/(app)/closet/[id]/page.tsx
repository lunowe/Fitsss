import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { BlockActions } from "@/components/closet/BlockActions";
import { GroupTitle } from "@/components/closet/GroupTitle";
import { PaperStage } from "@/components/closet/PaperStage";
import { count, headlineOf, materialLabelOf, sentenceCase, variationLabelOf } from "@/components/closet/labels";
import { InsetGroup, Screen, SwatchDot } from "@/components/shell";
import { PATTERN_LABELS, WEIGHT_LABELS, countFits, getPieceType, isGarment } from "@/domain";
import { cn } from "@/lib/utils";
import { getBlock, listBlocks } from "@/server/blocks-queries";
import { applyUserCatalog } from "@/server/catalog-queries";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const block = await getBlock(id);
  await applyUserCatalog();
  return { title: block ? headlineOf(block) : "Piece" };
}

/** Five dots, `value` of them filled. Used for warmth and formality. */
function Dots({ value, label }: { value: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 align-middle" role="img" aria-label={`${label} ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((step) => (
        <span key={step} aria-hidden className={cn("size-2 rounded-full", step <= value ? "bg-label" : "bg-fill-2")} />
      ))}
    </span>
  );
}

/** Name on the left, value on the right. Long values wrap instead of being cut. */
function Detail({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="pl-4">
      <div className="flex min-h-11 items-center justify-between gap-4 py-2.5 pr-4">
        <dt className="shrink-0 text-body">{name}</dt>
        <dd className="text-right text-body text-label-2">{children}</dd>
      </div>
    </div>
  );
}

function ColorValue({ name, hex }: { name: string; hex: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <SwatchDot hex={hex} size={14} className="ring-1 ring-inset ring-separator" />
      {name}
    </span>
  );
}

export default async function BlockDetailPage({ params }: Props) {
  const { id } = await params;
  const [block, closet] = await Promise.all([getBlock(id), listBlocks()]);
  if (!block) notFound();
  await applyUserCatalog();

  const type = getPieceType(block.typeId);
  if (!type) notFound();

  const material = materialLabelOf(block);
  const variation = variationLabelOf(block);
  const seasons = sentenceCase(block.seasons.join(", "));
  const all = countFits(closet);
  // The fits that would be gone without it.
  const inFits = block.archivedAt ? 0 : all - countFits(closet.filter((b) => b.id !== block.id));

  return (
    <Screen hasBottomBar>
      <PaperStage
        className="h-[clamp(300px,58dvh,560px)]"
        pieces={[block]}
        paperKey={block.id}
        back={{ href: "/closet", label: "Closet" }}
        caption={
          <>
            <h1 className="text-title-1">{block.nickname ?? headlineOf(block)}</h1>
            <p className="mt-1 text-subhead">
              {inFits > 0 ? `In ${inFits.toLocaleString("en-US")} of your ${count(all, "fit")}` : sentenceCase(block.label)}
            </p>
          </>
        }
      />

      <div className="space-y-6 pt-5">
        <InsetGroup className="mx-4">
          {block.nickname ? <Detail name="Piece">{headlineOf(block)}</Detail> : null}
          <Detail name="Color">
            <ColorValue name={block.color.name} hex={block.color.hex} />
          </Detail>
          {block.secondaryColor ? (
            <Detail name="Second color">
              <ColorValue name={block.secondaryColor.name} hex={block.secondaryColor.hex} />
            </Detail>
          ) : null}
          {variation ? <Detail name={isGarment(type) ? "Fit" : "Style"}>{variation}</Detail> : null}
          {block.pattern === "solid" ? null : <Detail name="Pattern">{PATTERN_LABELS[block.pattern]}</Detail>}
          {block.patternColor ? (
            <Detail name="Pattern color">
              <ColorValue name={block.patternColor.name} hex={block.patternColor.hex} />
            </Detail>
          ) : null}
          {material ? <Detail name="Material">{material}</Detail> : null}
          {isGarment(type) ? <Detail name="Weight">{WEIGHT_LABELS[block.effectiveWeight]}</Detail> : null}
          {block.quantity > 1 ? <Detail name="You own">{block.quantity}</Detail> : null}
        </InsetGroup>

        <div>
          <GroupTitle>When to wear it</GroupTitle>
          <InsetGroup className="mx-4">
            <Detail name="Warmth">
              <Dots value={block.warmth} label="Warmth" />
            </Detail>
            <Detail name="Dressiness">
              <Dots value={block.formality} label="Dressiness" />
            </Detail>
            <Detail name="Seasons">{block.seasons.length === 4 ? "All year" : seasons}</Detail>
          </InsetGroup>
        </div>

        {block.notes ? (
          <div>
            <GroupTitle>Notes</GroupTitle>
            <p className="mx-4 whitespace-pre-line rounded-xl bg-card px-4 py-3 text-body [overflow-wrap:anywhere]">{block.notes}</p>
          </div>
        ) : null}

        <BlockActions block={block} />
      </div>
    </Screen>
  );
}
