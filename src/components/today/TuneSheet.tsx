"use client";

import Link from "next/link";

import { Chip, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OCCASIONS, type OccasionId } from "@/domain";
import { MAX_STEER_LENGTH } from "@/lib/llm/generation-request";

export interface StyleOption {
  id: string;
  name: string;
}

/**
 * What the day asks for: where you are going, which version of yourself, and
 * anything else in your own words. Closing it without styling changes nothing.
 */
export function TuneSheet({
  open,
  onOpenChange,
  styles,
  styleId,
  onStyleChange,
  occasion,
  onOccasionChange,
  steer,
  onSteerChange,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  styles: StyleOption[];
  /** null means "Any". */
  styleId: string | null;
  onStyleChange: (styleId: string | null) => void;
  occasion: OccasionId;
  onOccasionChange: (occasion: OccasionId) => void;
  steer: string;
  onSteerChange: (steer: string) => void;
  onApply: () => void;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="What's the day like?"
      footer={
        <Button className="w-full" onClick={onApply}>
          Style me
        </Button>
      }
    >
      <form
        className="space-y-6 pt-2"
        onSubmit={(event) => {
          event.preventDefault();
          onApply();
        }}
      >
        <fieldset>
          <legend className="mb-2.5 text-headline">Where to?</legend>
          <div className="flex flex-wrap gap-2">
            {OCCASIONS.map((option) => (
              <Chip key={option.id} selected={occasion === option.id} onClick={() => onOccasionChange(option.id)}>
                {option.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-2.5 text-headline">Which style?</legend>
          {styles.length ? (
            <div className="flex flex-wrap gap-2">
              <Chip selected={styleId === null} onClick={() => onStyleChange(null)}>
                Any
              </Chip>
              {styles.map((style) => (
                <Chip key={style.id} selected={styleId === style.id} onClick={() => onStyleChange(style.id)}>
                  {style.name}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="text-subhead text-label-2">
              <Link href="/styles" className="font-medium text-tint">
                Describe a style
              </Link>{" "}
              you wear, like “clean minimal”, and pick it here.
            </p>
          )}
        </fieldset>

        <div>
          <label htmlFor="steer" className="mb-2.5 block text-headline">
            Anything else?
          </label>
          <Input
            id="steer"
            value={steer}
            onChange={(event) => onSteerChange(event.target.value)}
            placeholder="Oversized, no black"
            maxLength={MAX_STEER_LENGTH}
            enterKeyHint="go"
          />
        </div>
      </form>
    </Sheet>
  );
}
