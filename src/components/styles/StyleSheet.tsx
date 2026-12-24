"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createStyle, updateStyle } from "@/server/styles";
import type { Style } from "@/server/styles-queries";
import { MAX_STYLE_NAME, MAX_STYLE_TEXT } from "@/server/styles-validate";

const DESCRIPTION_PLACEHOLDER = "Mostly navy and white, relaxed t-shirts, straight jeans, white sneakers.";
const RULES_PLACEHOLDER = "No logos\nNo sweatpants";

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-2 block text-subhead font-semibold">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-footnote text-label-2">{hint}</span> : null}
    </label>
  );
}

/**
 * Creates or edits one style. State is seeded at mount, so the caller remounts
 * it with a changing `key` each time the sheet opens to drop a cancelled edit.
 */
export function StyleSheet({
  style,
  open,
  onOpenChange,
  onRequestDelete,
}: {
  /** Null when creating a new style. */
  style: Style | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestDelete?: (style: Style) => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(style?.name ?? "");
  const [description, setDescription] = useState(style?.description ?? "");
  const [rules, setRules] = useState(style?.rules ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save() {
    const input = { name, description, rules };
    startTransition(async () => {
      try {
        const result = style ? await updateStyle(style.id, input) : await createStyle(input);
        if (!result.ok) {
          setError(result.errors[0] ?? "Could not save this style");
          return;
        }
        onOpenChange(false);
        toast(style ? "Style saved" : "Style added");
        router.refresh();
      } catch {
        setError("Could not save this style. Check your connection.");
      }
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={style ? "Edit style" : "New style"}
      description={style ? undefined : "Say it the way you would to a friend."}
      footer={
        <div className="space-y-2">
          {error ? (
            <p role="alert" className="text-footnote text-destructive">
              {error}
            </p>
          ) : null}
          <Button className="w-full" onClick={save} disabled={pending || !name.trim()}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </div>
      }
    >
      <div className="space-y-7 pb-2 pt-2">
        <Field label="Name">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Clean minimal"
            maxLength={MAX_STYLE_NAME}
            autoCapitalize="sentences"
            className="text-body"
          />
        </Field>

        <Field label="Description" hint="Name the pieces, fits and colors you reach for. Fits are picked to match.">
          <Textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={DESCRIPTION_PLACEHOLDER}
            maxLength={MAX_STYLE_TEXT}
            rows={5}
            className="min-h-[128px] text-body"
          />
        </Field>

        <Field label="Rules" hint="One per line. Start with No or Never to rule something out.">
          <Textarea
            value={rules}
            onChange={(event) => setRules(event.target.value)}
            placeholder={RULES_PLACEHOLDER}
            maxLength={MAX_STYLE_TEXT}
            rows={4}
            className="min-h-[106px] text-body"
          />
        </Field>

        {style && onRequestDelete ? (
          <div className="pt-1">
            <Button
              variant="ghost"
              className="w-full text-destructive"
              onClick={() => onRequestDelete(style)}
              disabled={pending}
            >
              Delete style
            </Button>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
