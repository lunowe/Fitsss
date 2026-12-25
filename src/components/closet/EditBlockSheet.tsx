"use client";

import { useId, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Chip, SegmentedControl, Sheet } from "@/components/shell";
import { automaticPattern } from "@/components/silhouettes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  PATTERN_LABELS,
  WEIGHTS,
  WEIGHT_LABELS,
  customColor,
  fitLabel,
  getMaterial,
  isGarment,
  paletteToBlockColor,
  requirePieceType,
  variantLabel,
  type Block,
  type BlockColor,
  type BlockInput,
  type MaterialId,
  type Pattern,
  type Weight,
} from "@/domain";
import { backdropFor } from "@/domain/backdrops";
import { updateBlock } from "@/server/blocks";

import { Garment } from "./Garment";
import { Palette } from "./add/Palette";
import { QuantityStepper } from "./add/QuantityStepper";
import { OFFLINE, attempt } from "./attempt";
import { headlineOf } from "./labels";

/** One labelled control block inside the sheet. */
function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  const title = "mb-2 block text-subhead font-semibold text-label-2";
  return (
    <section>
      {htmlFor ? (
        <label htmlFor={htmlFor} className={title}>
          {label}
        </label>
      ) : (
        <h3 className={title}>{label}</h3>
      )}
      {children}
    </section>
  );
}

/** One colour from the palette, or one of your own. */
function ColorField({
  value,
  onChange,
  suggested,
}: {
  value: BlockColor;
  onChange: (color: BlockColor) => void;
  suggested?: readonly string[];
}) {
  const id = useId();
  const [open, setOpen] = useState(!value.paletteId);
  const [name, setName] = useState(value.paletteId ? "" : value.name);
  const [hex, setHex] = useState(value.paletteId ? "" : value.hex);

  function applyCustom(nextName: string, nextHex: string) {
    setName(nextName);
    setHex(nextHex);
    const custom = customColor(nextName, nextHex);
    if (custom) onChange(custom);
  }

  return (
    <div>
      <Palette suggested={suggested} selected={[value]} onPick={onChange}>
        <span className="flex size-11 items-center justify-center">
          <button
            type="button"
            aria-label="Another color"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
            className="relative flex size-9 items-center justify-center rounded-full bg-fill after:absolute after:-inset-1 active:scale-95"
          >
            <Plus size={18} strokeWidth={2.25} aria-hidden />
          </button>
        </span>
      </Palette>
      {open ? (
        <div className="mt-3 flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label htmlFor={`${id}-name`} className="mb-1.5 block text-footnote text-label-2">
              Color name
            </label>
            <Input
              id={`${id}-name`}
              value={name}
              onChange={(event) => applyCustom(event.target.value, hex)}
              placeholder="Dusty rose"
              maxLength={40}
              className="text-body"
            />
          </div>
          <div className="w-[108px]">
            <label htmlFor={`${id}-hex`} className="mb-1.5 block text-footnote text-label-2">
              Hex code
            </label>
            <Input
              id={`${id}-hex`}
              value={hex}
              onChange={(event) => applyCustom(name, event.target.value)}
              placeholder="#7a5230"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={7}
              className="text-body tabular-nums"
            />
          </div>
          <span
            className="relative size-11 shrink-0 rounded-full ring-1 ring-inset ring-separator"
            style={{ background: customColor(name, hex)?.hex ?? "var(--color-fill)" }}
          >
            <input
              type="color"
              aria-label="Pick a color by eye"
              value={customColor(name, hex)?.hex ?? "#8e8e93"}
              onChange={(event) => applyCustom(name, event.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Edits one block. The piece type is fixed — every vocabulary here comes from
 * that type's catalog entry, so changing the type means removing and re-adding.
 *
 * State is seeded from `block` at mount, so the caller remounts this (via a
 * changing `key`) each time the sheet opens to drop a cancelled edit.
 */
export function EditBlockSheet({
  block,
  open,
  onOpenChange,
}: {
  block: Block;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const type = requirePieceType(block.typeId);
  const garment = isGarment(type);

  const [color, setColor] = useState<BlockColor>(block.color);
  const [secondary, setSecondary] = useState<BlockColor | undefined>(block.secondaryColor);
  const [fit, setFit] = useState(block.fit ?? "");
  const [variant, setVariant] = useState(block.variant ?? "");
  const [material, setMaterial] = useState<MaterialId | undefined>(block.material);
  const [pattern, setPattern] = useState<Pattern>(block.pattern);
  const [patternColor, setPatternColor] = useState<BlockColor | undefined>(block.patternColor);
  const [weight, setWeight] = useState<Weight>(block.effectiveWeight);
  const [quantity, setQuantity] = useState(block.quantity);
  const [nickname, setNickname] = useState(block.nickname ?? "");
  const [notes, setNotes] = useState(block.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const patterns: readonly Pattern[] = type.patternOptions.includes("solid")
    ? type.patternOptions
    : ["solid", ...type.patternOptions];

  const draft = {
    typeId: block.typeId,
    color,
    secondaryColor: secondary,
    fit: garment ? fit : undefined,
    variant: garment ? undefined : variant,
    pattern,
    patternColor: pattern === "solid" ? undefined : patternColor,
  };
  const paper = backdropFor([color.hex], block.id);

  async function save() {
    const input: BlockInput = {
      ...draft,
      material,
      weight: garment ? weight : block.weight,
      quantity,
      nickname: nickname.trim() || undefined,
      notes: notes.trim() || undefined,
    };
    setError(null);
    setPending(true);
    const result = await attempt(() => updateBlock(block.id, input));
    setPending(false);
    if (!result?.ok) {
      setError(result ? (result.errors[0] ?? "This piece could not be saved.") : `${OFFLINE} Your changes are still here.`);
      return;
    }
    onOpenChange(false);
    toast("Saved");
    router.refresh();
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={headlineOf(draft)}
      className="h-[90dvh]"
      headerTrailing={
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="-mr-2 -mt-2 h-11 px-2 text-body text-tint active:opacity-60"
        >
          Cancel
        </button>
      }
      footer={
        <div className="space-y-2">
          {error ? (
            <p role="alert" className="text-footnote text-destructive">
              {error}
            </p>
          ) : null}
          <Button className="w-full" onClick={save} disabled={pending}>
            {pending ? "Saving" : "Save"}
          </Button>
        </div>
      }
    >
      <div
        className="sticky top-0 z-10 h-36 rounded-[20px] p-3 transition-colors duration-300"
        style={{ backgroundColor: paper.hex }}
      >
        <Garment piece={draft} />
      </div>
      <div className="space-y-7 pb-2 pt-5">
        <Field label="Color">
          <ColorField value={color} onChange={setColor} suggested={type.suggestedColors} />
        </Field>

        <Field label="Second color">
          {secondary ? (
            <div className="space-y-3">
              <ColorField value={secondary} onChange={setSecondary} />
              <Button variant="ghost" size="sm" className="min-h-11 px-0" onClick={() => setSecondary(undefined)}>
                Remove second color
              </Button>
            </div>
          ) : (
            <Chip
              aria-pressed={undefined}
              onClick={() => setSecondary(paletteToBlockColor(color.paletteId === "white" ? "black" : "white"))}
              leading={<Plus size={15} aria-hidden />}
            >
              Add a second color
            </Chip>
          )}
        </Field>

        {garment ? (
          <Field label="Fit">
            <div className="flex flex-wrap gap-2">
              {type.fitOptions?.map((option) => (
                <Chip key={option} selected={fit === option} onClick={() => setFit(option)}>
                  {fitLabel(option)}
                </Chip>
              ))}
            </div>
          </Field>
        ) : (
          <Field label="Style">
            <div className="flex flex-wrap gap-2">
              {type.variantOptions?.map((option) => (
                <Chip key={option} selected={variant === option} onClick={() => setVariant(option)}>
                  {variantLabel(option)}
                </Chip>
              ))}
            </div>
          </Field>
        )}

        <Field label="Material">
          <div className="flex flex-wrap gap-2">
            <Chip selected={material === undefined} onClick={() => setMaterial(undefined)}>
              None
            </Chip>
            {type.materialOptions.map((option) => (
              <Chip key={option} selected={material === option} onClick={() => setMaterial(option)}>
                {getMaterial(option).label}
              </Chip>
            ))}
          </div>
        </Field>

        <Field label="Pattern">
          <div className="flex flex-wrap gap-2">
            {patterns.map((option) => (
              <Chip key={option} selected={pattern === option} onClick={() => setPattern(option)}>
                {PATTERN_LABELS[option]}
              </Chip>
            ))}
          </div>
        </Field>

        {pattern !== "solid" ? (
          <Field label="Pattern color">
            {patternColor ? (
              <div className="space-y-3">
                <ColorField value={patternColor} onChange={setPatternColor} />
                <Button variant="ghost" size="sm" className="min-h-11 px-0" onClick={() => setPatternColor(undefined)}>
                  Use the automatic color
                </Button>
              </div>
            ) : (
              <Chip
                aria-pressed={undefined}
                // Starts from the automatic color, so the first tap changes nothing yet.
                onClick={() => setPatternColor(paletteToBlockColor(automaticPattern(color.hex).id))}
                leading={<Plus size={15} aria-hidden />}
              >
                Pick a pattern color
              </Chip>
            )}
          </Field>
        ) : null}

        {garment ? (
          <Field label="Weight">
            <SegmentedControl
              label="Weight"
              value={weight}
              onValueChange={setWeight}
              options={WEIGHTS.map((option) => ({ value: option, label: WEIGHT_LABELS[option] }))}
            />
          </Field>
        ) : null}

        <Field label="How many you own">
          <QuantityStepper quantity={quantity} onChange={setQuantity} label={block.label} />
        </Field>

        <Field label="Name" htmlFor="edit-nickname">
          <Input
            id="edit-nickname"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="The good Uniqlo one"
            maxLength={60}
            className="text-body"
          />
        </Field>

        <Field label="Notes" htmlFor="edit-notes">
          <Textarea
            id="edit-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Collar stretches, wear it under something"
            maxLength={500}
            className="text-body"
          />
        </Field>
      </div>
    </Sheet>
  );
}
