"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { BottomBar, InsetGroup, Row, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import type { Block } from "@/domain";
import { archiveBlock, restoreBlock } from "@/server/blocks";

import { EditBlockSheet } from "./EditBlockSheet";
import { OFFLINE, attempt } from "./attempt";

/** What you can do with a piece: style it, edit it, put it away. */
export function BlockActions({ block }: { block: Block }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  // Bumped on every open so EditBlockSheet remounts and re-seeds from `block`.
  const [editSession, setEditSession] = useState(0);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const archived = block.archivedAt !== null;

  async function remove() {
    setPending(true);
    const result = await attempt(() => archiveBlock(block.id));
    setPending(false);
    if (!result?.ok) {
      toast.error(result ? "This piece is already gone from your closet" : OFFLINE);
      return;
    }
    setRemoveOpen(false);
    toast("Moved to Archived");
    router.push("/closet");
    router.refresh();
  }

  async function restore() {
    setPending(true);
    const result = await attempt(() => restoreBlock(block.id));
    setPending(false);
    if (!result?.ok) {
      toast.error(result ? (result.full ?? "This piece was already deleted") : OFFLINE);
      return;
    }
    toast("Back in your closet");
    router.refresh();
  }

  return (
    <>
      {archived ? null : (
        <InsetGroup className="mx-4">
          <Row title="Remove from closet" destructive onClick={() => setRemoveOpen(true)} />
        </InsetGroup>
      )}

      <BottomBar>
        <Button
          variant="secondary"
          className="shrink-0 px-6"
          onClick={() => {
            setEditSession(editSession + 1);
            setEditOpen(true);
          }}
        >
          Edit
        </Button>
        {archived ? (
          <Button className="flex-1" onClick={restore} disabled={pending}>
            Restore
          </Button>
        ) : (
          <Button className="flex-1" asChild>
            <Link href={`/today?pin=${block.id}`}>Style this</Link>
          </Button>
        )}
      </BottomBar>

      <EditBlockSheet key={editSession} block={block} open={editOpen} onOpenChange={setEditOpen} />

      <Sheet open={removeOpen} onOpenChange={setRemoveOpen} title={`Remove the ${block.label}?`}>
        <p className="text-callout text-label-2">It moves to Archived. You can bring it back any time.</p>
        <div className="mt-5 space-y-2 pb-2">
          <Button variant="destructive" className="w-full" onClick={remove} disabled={pending}>
            {pending ? "Removing" : "Remove"}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setRemoveOpen(false)}>
            Keep it
          </Button>
        </div>
      </Sheet>
    </>
  );
}
