"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";

import { BottomBar, Chip, Screen, SegmentedControl, SwatchDot } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  PATTERN_LABELS,
  WEIGHTS,
  WEIGHT_LABELS,
  categoryIdOf,
  fitLabel,
  getMaterial,
  getPieceType,
  variantLabel,
  type BlockColor,
  type Category,
  type MaterialId,
  type Pattern,
  type PieceType,
  type Weight,
} from "@/domain";
import { cn } from "@/lib/utils";

import { GroupTitle } from "../GroupTitle";
import { PaperStage } from "../PaperStage";
import { count as countOf, headlineOf } from "../labels";
import { colorKey, draftCount, expandDraft, type CartInput, type Draft } from "./cart";
import { CustomColorSheet } from "./CustomColorSheet";
import { NextSheet } from "./NextSheet";
import { defaultCut, showcase } from "./order";
import { Palette, PaletteSwatch } from "./Palette";
import { ReadySheet } from "./ReadySheet";
import { useCart } from "./useCart";

const WEIGHT_SEGMENTS = WEIGHTS.map((w) => ({ value: w, label: WEIGHT_LABELS[w] }));

/** One tap can make a lot of combinations; past this it is a mistake. */
const MAX_AT_ONCE = 60;

function Section({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  return (
    <section>
      <GroupTitle>{title}</GroupTitle>
      <div className="mx-4 rounded-xl bg-card p-3">{children}</div>
      {footer ? <p className="mt-2 px-4 text-footnote text-label-2">{footer}</p> : null}
    </section>
  );
}

/** Adds or removes one value; the newest is always last. */
function toggled<T>(list: readonly T[], value: T, same: (a: T, b: T) => boolean = Object.is): T[] {
  return list.some((v) => same(v, value)) ? list.filter((v) => !same(v, value)) : [...list, value];
}

/**
 * Describes one kind of piece while it hangs in front of you. Several colours
 * and fits can be picked at once: every combination becomes a piece.
 */
export function Configurator({ type, owned }: { type: PieceType; owned: Category[] }) {
  const { add, count: ready, lines } = useCart();

  const usesFit = type.fitOptions !== undefined;
  const options = (usesFit ? type.fitOptions : type.variantOptions) ?? [];
  const optionLabel = usesFit ? fitLabel : variantLabel;

  const [colors, setColors] = useState<BlockColor[]>([]);
  // The usual cut is a guess, so the first tap replaces it instead of adding to it.
  const [guessed, setGuessed] = useState(true);
  const [cuts, setCuts] = useState<string[]>([defaultCut(type)]);
  const [materials, setMaterials] = useState<MaterialId[]>([]);
  const [pattern, setPattern] = useState<Pattern>("solid");
  const [patternColor, setPatternColor] = useState<BlockColor | undefined>();
  const [weight, setWeight] = useState<Weight>(type.defaultWeight);
  const [nickname, setNickname] = useState("");
  const [notes, setNotes] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const [customFor, setCustomFor] = useState<"color" | "pattern" | null>(null);
  const [nextOpen, setNextOpen] = useState(false);
  const [readyOpen, setReadyOpen] = useState(false);

  const draft = useMemo<Draft>(
    () => ({
      typeId: type.id,
      colors,
      options: cuts,
      materials,
      pattern,
      patternColor,
      weight,
      nickname: nickname.trim() || undefined,
      notes: notes.trim() || undefined,
    }),
    [type.id, colors, cuts, materials, pattern, patternColor, weight, nickname, notes],
  );
  const total = draftCount(draft);

  // Nothing picked yet still shows a garment, in its usual colour.
  const sample = showcase(type);
  const preview: CartInput[] = expandDraft(
    {
      ...draft,
      colors: colors.length ? colors : [sample.color],
      options: cuts.length ? cuts : [defaultCut(type)],
      materials: [],
      nickname: undefined,
      notes: undefined,
    },
    usesFit,
  );
  const front = preview[preview.length - 1];
  const waiting = [...owned, ...lines.map((line) => getPieceType(line.input.typeId)?.category)].filter((c): c is Category =>
    Boolean(c),
  );

  const customs = colors.filter((c) => !c.paletteId);

  function pickCut(option: string) {
    setCuts(guessed ? [option] : toggled(cuts, option));
    setGuessed(false);
  }

  function submit() {
    if (total === 0 || total > MAX_AT_ONCE) return;
    add(expandDraft(draft, usesFit));
    setColors([]);
    setNickname("");
    setNotes("");
    setNextOpen(true);
  }

  const label =
    colors.length === 0
      ? "Pick a color"
      : cuts.length === 0
        ? `Pick a ${usesFit ? "fit" : "style"}`
        : total > MAX_AT_ONCE
          ? `That makes ${total}. Pick fewer`
          : `Add ${countOf(total, "piece")}`;

  const customCell = (onOpen: () => void) => (
    <span className="flex size-11 items-center justify-center">
      <button
        type="button"
        onClick={onOpen}
        aria-label="Another color"
        className="relative flex size-9 items-center justify-center rounded-full bg-fill text-label transition-transform duration-150 ease-out after:absolute after:-inset-1 active:scale-95"
      >
        <Plus size={18} strokeWidth={2.25} aria-hidden />
      </button>
    </span>
  );

  return (
    <Screen hasBottomBar>
      <PaperStage
        className="sticky top-0 z-20 h-[clamp(196px,36dvh,340px)]"
        pieces={preview}
        paperKey={type.id}
        back={{ href: `/closet/add#${categoryIdOf(type)}`, label: "All pieces" }}
        trailing={
          ready ? (
            <button
              type="button"
              onClick={() => setReadyOpen(true)}
              className="-mr-2 flex h-11 items-center px-2 text-subhead font-semibold tabular-nums active:opacity-60"
            >
              {ready} ready
            </button>
          ) : null
        }
        caption={
          <div className="text-center">
            <h1 className="text-title-3 leading-6">{headlineOf(front)}</h1>
            <p className="truncate text-subhead">
              {colors.length ? colors.map((c, i) => (i ? c.name.toLowerCase() : c.name)).join(", ") : "Which color is yours?"}
            </p>
          </div>
        }
      />

      <div className="space-y-6 pt-5">
        <Section title="Color">
          <Palette
            suggested={type.suggestedColors}
            selected={colors}
            onPick={(c) => setColors(toggled(colors, c, (a, b) => colorKey(a) === colorKey(b)))}
          >
            {customs.map((c) => (
              <PaletteSwatch key={colorKey(c)} color={c} selected onPick={() => setColors(colors.filter((x) => x !== c))} />
            ))}
            {customCell(() => setCustomFor("color"))}
          </Palette>
        </Section>

        <Section title={usesFit ? "Fit" : "Style"}>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <Chip key={option} selected={cuts.includes(option)} onClick={() => pickCut(option)}>
                {optionLabel(option)}
              </Chip>
            ))}
          </div>
        </Section>

        {type.patternOptions.length > 1 ? (
          <Section title="Pattern">
            <div className="flex flex-wrap gap-2">
              {type.patternOptions.map((p) => (
                <Chip key={p} selected={pattern === p} onClick={() => setPattern(p)}>
                  {PATTERN_LABELS[p]}
                </Chip>
              ))}
            </div>
            {pattern !== "solid" ? (
              <div className="mt-4 border-t border-separator pt-3">
                <div className="mb-1 flex min-h-11 items-center justify-between">
                  <h3 className="flex items-center gap-2 text-subhead font-medium">
                    Pattern color
                    {patternColor ? <SwatchDot hex={patternColor.hex} size={16} /> : null}
                  </h3>
                  <Chip selected={!patternColor} onClick={() => setPatternColor(undefined)}>
                    Automatic
                  </Chip>
                </div>
                <Palette selected={patternColor ? [patternColor] : []} onPick={setPatternColor}>
                  {patternColor && !patternColor.paletteId ? (
                    <PaletteSwatch color={patternColor} selected onPick={() => setPatternColor(undefined)} />
                  ) : null}
                  {customCell(() => setCustomFor("pattern"))}
                </Palette>
              </div>
            ) : null}
          </Section>
        ) : null}

        <Section title="Material" footer="Optional. It helps match your clothes to the weather.">
          <div className="flex flex-wrap gap-2">
            {type.materialOptions.map((material) => (
              <Chip
                key={material}
                selected={materials.includes(material)}
                onClick={() => setMaterials(toggled(materials, material))}
              >
                {getMaterial(material).label}
              </Chip>
            ))}
          </div>
        </Section>

        {usesFit ? (
          <Section title="Weight">
            <SegmentedControl options={WEIGHT_SEGMENTS} value={weight} onValueChange={setWeight} label="Weight" />
          </Section>
        ) : null}

        <section className="mx-4 overflow-hidden rounded-xl bg-card">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(!moreOpen)}
            className="flex min-h-12 w-full items-center justify-between px-4 text-left text-body active:bg-fill"
          >
            Name and notes
            <ChevronDown
              size={18}
              aria-hidden
              className={cn("text-label-3 transition-transform duration-200 ease-out", moreOpen && "rotate-180")}
            />
          </button>
          {moreOpen ? (
            <div className="space-y-4 border-t border-separator p-4">
              <div>
                <Label htmlFor="nickname" className="mb-1.5 block">
                  Name
                </Label>
                <Input
                  id="nickname"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="The good Uniqlo one"
                  maxLength={60}
                  className="bg-card-2 text-body"
                />
              </div>
              <div>
                <Label htmlFor="notes" className="mb-1.5 block">
                  Notes
                </Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Shrinks in the dryer"
                  maxLength={500}
                  className="bg-card-2 text-body"
                />
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <BottomBar>
        <Button className="w-full tabular-nums" disabled={total === 0 || total > MAX_AT_ONCE} onClick={submit}>
          {label}
        </Button>
      </BottomBar>

      <CustomColorSheet
        open={customFor !== null}
        onOpenChange={(open) => {
          if (!open) setCustomFor(null);
        }}
        onAdd={(color) => {
          if (customFor === "pattern") setPatternColor(color);
          else if (!colors.some((c) => colorKey(c) === colorKey(color))) setColors([...colors, color]);
        }}
      />
      <NextSheet type={type} owned={new Set(waiting)} open={nextOpen} onOpenChange={setNextOpen} />
      <ReadySheet open={readyOpen} onOpenChange={setReadyOpen} />
    </Screen>
  );
}
