"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS } from "@/domain";
import { cn } from "@/lib/utils";

import { Garment } from "../Garment";
import { GroupTitle } from "../GroupTitle";
import { colorLineOf, count as countOf, headlineOf } from "../labels";
import { groupByCategory, type CartLine } from "./cart";
import { QuantityStepper } from "./QuantityStepper";
import { useCart } from "./useCart";
import { useSaveCart } from "./useSaveCart";

/** How long a removed row fades before it leaves the list. */
const REMOVE_MS = 150;

/** Everything picked but not saved yet, grouped by category. */
export function ReadySheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { lines, count, setQuantity, clear } = useCart();
  const { save, pending } = useSaveCart(() => onOpenChange(false));
  const [removing, setRemoving] = useState<string[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);

  function change(line: CartLine, quantity: number) {
    if (quantity >= 1) {
      setQuantity(line.key, quantity);
      return;
    }
    setRemoving((current) => [...current, line.key]);
    timers.current.push(
      setTimeout(() => {
        setQuantity(line.key, 0);
        setRemoving((current) => current.filter((key) => key !== line.key));
      }, REMOVE_MS),
    );
  }

  return (
    <Sheet
      open={open && count > 0}
      onOpenChange={onOpenChange}
      title={`${countOf(count, "piece")} ready`}
      description="They are not in your closet yet."
      bodyClassName="pb-3"
      footer={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              onOpenChange(false);
              clear();
            }}
            disabled={pending}
            className="h-11 shrink-0 px-2 text-body text-tint transition-opacity duration-150 active:opacity-60 disabled:opacity-40"
          >
            Clear
          </button>
          <Button className="min-w-0 flex-1" disabled={pending} onClick={save}>
            {pending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
            {pending ? "Adding" : "Add to closet"}
          </Button>
        </div>
      }
    >
      <div className="space-y-5 pt-1">
        {groupByCategory(lines).map((group) => (
          <section key={group.category}>
            <GroupTitle className="px-1">{CATEGORY_LABELS[group.category]}</GroupTitle>
            <ul className="overflow-hidden rounded-xl bg-card-2">
              {group.lines.map((line, i) => (
                <li
                  key={line.key}
                  className={cn(
                    "flex items-center gap-3 py-2 pl-3 pr-2 transition-opacity duration-150 ease-out",
                    i > 0 && "border-t border-separator",
                    removing.includes(line.key) && "opacity-0",
                  )}
                >
                  <span className="size-12 shrink-0">
                    <Garment piece={line.input} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-subhead font-medium">{headlineOf(line.input)}</div>
                    <div className="text-footnote text-label-2">{colorLineOf(line.input)}</div>
                  </div>
                  <QuantityStepper
                    quantity={line.quantity}
                    onChange={(quantity) => change(line, quantity)}
                    label={`${line.input.color.name} ${headlineOf(line.input)}`.toLowerCase()}
                    removable
                  />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Sheet>
  );
}
