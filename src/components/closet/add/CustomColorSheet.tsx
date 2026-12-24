"use client";

import { useId, useState } from "react";
import { Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { customColor, isLightHex, normalizeHex, type BlockColor } from "@/domain";
import { cn } from "@/lib/utils";

const DEFAULT_HEX = "#8e8e93";

/**
 * Sheet for adding a colour the palette does not cover. The hex can be typed
 * or picked with the native colour picker, which sits invisibly over the
 * preview swatch so the swatch itself is the tap target.
 *
 * Every custom colour starts from a clean slate — the fields are reset on the
 * way out, so two customs never share a hex.
 */
export function CustomColorSheet({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (color: BlockColor) => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [hex, setHex] = useState(DEFAULT_HEX);
  const [preview, setPreview] = useState(DEFAULT_HEX);

  const color = customColor(name, hex);

  function changeHex(next: string) {
    setHex(next);
    // Keep the last valid colour on screen while a hex is half-typed.
    const normalized = normalizeHex(next);
    if (normalized) setPreview(normalized);
  }

  function close(next: boolean) {
    if (!next) {
      setName("");
      setHex(DEFAULT_HEX);
      setPreview(DEFAULT_HEX);
    }
    onOpenChange(next);
  }

  function submit() {
    if (!color) return;
    onAdd(color);
    close(false);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={close}
      title="Another color"
      description="Tap the circle to match it by eye."
      footer={
        <Button className="w-full" disabled={!color} onClick={submit}>
          Add color
        </Button>
      }
    >
      <div className="space-y-4 pt-1">
        <div className="flex items-start gap-4">
          <div
            className={cn(
              "relative mt-1 size-24 shrink-0 rounded-full",
              isLightHex(preview) && "ring-1 ring-inset ring-separator",
            )}
            style={{ background: preview }}
          >
            <input
              type="color"
              aria-label="Pick a color"
              value={preview}
              onChange={(e) => changeHex(e.target.value)}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <Label htmlFor={`${id}-name`} className="mb-1.5 block">
                Name
              </Label>
              <Input
                id={`${id}-name`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Dusty rose"
                maxLength={40}
                autoComplete="off"
                className="bg-card-2 text-body"
              />
            </div>
            <div>
              <Label htmlFor={`${id}-hex`} className="mb-1.5 block">
                Hex code
              </Label>
              <Input
                id={`${id}-hex`}
                value={hex}
                onChange={(e) => changeHex(e.target.value)}
                placeholder="#rrggbb"
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="off"
                className="bg-card-2 text-body tabular-nums"
                aria-invalid={!color}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                }}
              />
            </div>
          </div>
        </div>
        {color ? null : <p className="text-footnote text-destructive">A hex code looks like #7a5230.</p>}
      </div>
    </Sheet>
  );
}
