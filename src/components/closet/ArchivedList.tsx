"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { SectionFooter, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import type { Block } from "@/domain";
import { cn } from "@/lib/utils";
import { deleteBlock, restoreBlock } from "@/server/blocks";

import { Garment } from "./Garment";
import { OFFLINE, attempt } from "./attempt";
import { colorLineOf, headlineOf } from "./labels";

/** Archived pieces, each restorable or deletable for good. */
export function ArchivedList({ blocks }: { blocks: Block[] }) {
  const router = useRouter();
  const [target, setTarget] = useState<Block | null>(null);
  /** The piece being restored or deleted right now. */
  const [busy, setBusy] = useState<string | null>(null);

  async function restore(block: Block) {
    setBusy(block.id);
    const result = await attempt(() => restoreBlock(block.id));
    setBusy(null);
    if (!result?.ok) {
      toast.error(result ? (result.full ?? "This piece was already deleted") : OFFLINE);
      return;
    }
    toast("Back in your closet");
    router.refresh();
  }

  async function confirmDelete() {
    if (!target) return;
    setBusy(target.id);
    const result = await attempt(() => deleteBlock(target.id));
    setBusy(null);
    if (!result) {
      toast.error(OFFLINE);
      return;
    }
    setTarget(null);
    toast(result.ok ? "Deleted" : "This piece was already deleted");
    router.refresh();
  }

  return (
    <>
      <ul className="mx-4 overflow-hidden rounded-xl bg-card">
        {blocks.map((block, i) => (
          <li key={block.id} className={cn("flex items-center gap-3 py-2 pl-3 pr-1", i > 0 && "border-t border-separator")}>
            <span className="size-14 shrink-0">
              <Garment piece={block} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-subhead font-medium">{block.nickname ?? headlineOf(block)}</span>
              <span className="block text-footnote text-label-2">{colorLineOf(block)}</span>
            </span>
            <button
              type="button"
              onClick={() => restore(block)}
              disabled={busy !== null}
              aria-label={`Restore ${block.label}`}
              className="flex h-11 shrink-0 items-center px-2 text-subhead font-medium text-tint active:opacity-60 disabled:opacity-40"
            >
              Restore
            </button>
            <button
              type="button"
              onClick={() => setTarget(block)}
              disabled={busy !== null}
              aria-label={`Delete ${block.label} for good`}
              className="flex size-11 shrink-0 items-center justify-center text-destructive active:opacity-60 disabled:opacity-40"
            >
              <Trash2 size={19} strokeWidth={1.75} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <SectionFooter className="px-8">Deleting cannot be undone.</SectionFooter>

      <Sheet
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={target ? `Delete the ${target.label}?` : "Delete piece?"}
      >
        <p className="text-callout text-label-2">It is gone for good, along with its history.</p>
        <div className="mt-5 space-y-2 pb-2">
          <Button variant="destructive" className="w-full" onClick={confirmDelete} disabled={busy !== null}>
            {busy ? "Deleting" : "Delete for good"}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setTarget(null)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </>
  );
}
