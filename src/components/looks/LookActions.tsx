"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Share } from "lucide-react";
import { toast } from "sonner";

import { WornMoment } from "@/components/log/WornMoment";
import { ShareFitSheet } from "@/components/share/ShareFitSheet";
import { BottomBar, InsetGroup, Row, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { blocksForSlots, isOccasionId, type Block } from "@/domain";
import { streakAfterToday, type Streak } from "@/domain/log";
import { forgetLook, forgetWear } from "@/components/mix/session";
import { archiveLook, markWorn, renameLook, undoWorn } from "@/server/looks";
import type { Look } from "@/server/looks-queries";
import { MAX_LOOK_NAME } from "@/server/looks-validate";

/** Wear and share, always under the thumb, plus rename and remove. */
export function LookActions({
  look,
  blocks,
  streak,
  wornToday,
}: {
  look: Look;
  blocks: Block[];
  /** The streak before this look is worn. */
  streak: Streak;
  /** This very fit is already on today's square. */
  wornToday: boolean;
}) {
  const router = useRouter();
  const [renameOpen, setRenameOpen] = useState(false);
  const [name, setName] = useState(look.name);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  /** The streak to celebrate, frozen so a refresh behind the moment cannot change it. */
  const [reward, setReward] = useState<Streak | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);

  const worn = wornToday || reward !== null;
  const occasion = look.occasion && isOccasionId(look.occasion) ? look.occasion : undefined;
  const pieces = blocksForSlots(look.slots, new Map(blocks.map((block) => [block.id, block])));

  function wear() {
    startTransition(async () => {
      try {
        const result = await markWorn(look.id);
        if (!result.ok) {
          toast(result.errors[0] ?? "Could not log this fit");
          return;
        }
        setReward(streakAfterToday(streak));
        setRewardOpen(true);
      } catch {
        toast("Could not log this fit. Check your connection.");
      }
    });
  }

  function rename() {
    startTransition(async () => {
      try {
        const result = await renameLook(look.id, name);
        if (!result.ok) {
          setError(result.errors[0] ?? "Could not rename this look");
          return;
        }
        setRenameOpen(false);
        toast("Renamed");
        router.refresh();
      } catch {
        toast("Could not rename this look. Check your connection.");
      }
    });
  }

  function remove() {
    startTransition(async () => {
      try {
        const result = await archiveLook(look.id);
        if (!result.ok) {
          toast(result.errors[0] ?? "Could not remove this look");
          return;
        }
        forgetLook(look.id);
        setRemoveOpen(false);
        toast("Look removed");
        router.push("/looks");
        router.refresh();
      } catch {
        toast("Could not remove this look. Check your connection.");
      }
    });
  }

  return (
    <>
      <InsetGroup className="mx-4">
        <Row
          title="Rename"
          chevron
          onClick={() => {
            setName(look.name);
            setError(null);
            setRenameOpen(true);
          }}
        />
        <Row title="Remove from Looks" destructive onClick={() => setRemoveOpen(true)} />
      </InsetGroup>

      <BottomBar>
        <Button className="flex-1" variant={worn ? "secondary" : "default"} onClick={wear} disabled={pending || worn}>
          {worn ? <Check size={20} strokeWidth={2.5} aria-hidden /> : null}
          {worn ? "Worn today" : pending ? "Logging…" : "Wear today"}
        </Button>
        <Button variant="secondary" className="px-6" onClick={() => setShareOpen(true)}>
          <Share size={20} strokeWidth={2} aria-hidden /> Share
        </Button>
      </BottomBar>

      {reward ? (
        <WornMoment
          open={rewardOpen}
          onOpenChange={(open) => {
            setRewardOpen(open);
            if (!open) router.refresh();
          }}
          pieces={pieces}
          streak={reward}
          onUndo={() => {
            setRewardOpen(false);
            startTransition(async () => {
              try {
                await undoWorn(look.id);
                forgetWear(look.id);
                setReward(null);
                router.refresh();
              } catch {
                toast("Could not undo that. Check your connection.");
              }
            });
          }}
        />
      ) : null}

      <ShareFitSheet
        open={shareOpen}
        onOpenChange={setShareOpen}
        name={look.name}
        slots={look.slots}
        blocks={blocks}
        context={{ occasion, weather: look.weather }}
      />

      <Sheet
        open={renameOpen}
        onOpenChange={setRenameOpen}
        title="Rename look"
        footer={
          <div className="space-y-2">
            {error ? (
              <p role="alert" className="text-footnote text-destructive">
                {error}
              </p>
            ) : null}
            <Button className="w-full" onClick={rename} disabled={pending || !name.trim()}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        }
      >
        <Input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Easy Monday"
          maxLength={MAX_LOOK_NAME}
          aria-label="Look name"
          className="text-body"
        />
      </Sheet>

      <Sheet open={removeOpen} onOpenChange={setRemoveOpen} title={`Remove ${look.name}?`}>
        <p className="text-callout text-label-2">
          Your pieces stay in the closet and the days you wore it stay in the log.
        </p>
        <div className="mt-5 space-y-2 pb-2">
          <Button variant="destructive" className="w-full" onClick={remove} disabled={pending}>
            {pending ? "Removing…" : "Remove"}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => setRemoveOpen(false)}>
            Cancel
          </Button>
        </div>
      </Sheet>
    </>
  );
}
