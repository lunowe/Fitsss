"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";

import { Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABELS, pieceTypesFor, type Category, type PieceType } from "@/domain";
import { missingForFit } from "@/domain/starter";

import { Garment } from "../Garment";
import { count as countOf } from "../labels";
import { TypeTile } from "./TypeTile";
import { ADD_ORDER, showcase } from "./order";
import { useCart } from "./useCart";
import { useSaveCart } from "./useSaveCart";

/**
 * Right after something is added: the closet's next gap, one tap away, or
 * everything into the closet. Never a dead end.
 */
export function NextSheet({
  type,
  owned,
  open,
  onOpenChange,
}: {
  type: PieceType;
  /** Categories already in the closet or waiting. */
  owned: ReadonlySet<Category>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { count } = useCart();
  const { save, pending } = useSaveCart();
  const missing = missingForFit(owned);
  const gaps = ADD_ORDER.filter((c) => c !== type.category && !owned.has(c) && c !== "fullbody");
  const others = ADD_ORDER.filter((c) => c !== type.category && owned.has(c));
  const next = [...new Set([...(missing && missing !== type.category ? [missing] : []), ...gaps, ...others])].slice(0, 3);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={`${countOf(count, "piece")} ready`}
      description="What else do you have?"
      footer={
        <Button className="w-full" onClick={save} disabled={pending || count === 0}>
          {pending ? <Loader2 size={18} className="animate-spin" aria-hidden /> : null}
          {pending ? "Adding" : `Add ${countOf(count, "piece")} to closet`}
        </Button>
      }
    >
      <ul className="grid grid-cols-3 gap-2 pt-1">
        {next.map((category) => (
          <li key={category}>
            <TypeTile
              href={`/closet/add#${category}`}
              label={CATEGORY_LABELS[category]}
              piece={showcase(pieceTypesFor(category)[0])}
              className="bg-card-2"
            />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="flex h-[60px] flex-1 items-center gap-3 rounded-[20px] bg-card-2 px-3 text-left text-subhead font-medium active:scale-[0.98]"
        >
          <span className="size-10 shrink-0">
            <Garment piece={showcase(type)} />
          </span>
          Another {type.label.toLowerCase().replace(/^t-/, "T-")}
        </button>
        <Link
          href="/closet/add"
          className="flex h-[60px] items-center rounded-[20px] bg-card-2 px-4 text-subhead font-medium active:scale-[0.98]"
        >
          Everything
        </Link>
      </div>
    </Sheet>
  );
}
