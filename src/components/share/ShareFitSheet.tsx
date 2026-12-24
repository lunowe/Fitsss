"use client";

import { Check, Download, Link2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { backdropOf } from "@/components/outfit/FitSheet";
import { InsetGroup, Row, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { blocksForSlots, scoreFit, type Block, type OutfitSlots, type SharedFit } from "@/domain";
import { fitUrl, storyPath } from "@/lib/share/site";
import type { ShareContext } from "@/lib/share/validate";
import { resultLine, totalVotes, type VoteCounts } from "@/lib/share/votes";
import { createSharedFit, getShareState } from "@/server/share";

import { StoryCard } from "./StoryCard";
import { copyText } from "./actions";

interface ShareFitProps {
  name: string;
  slots: OutfitSlots;
  blocks: Block[];
  /** What the fit was scored for, so the link shows the same number the screen does. */
  context?: ShareContext;
}

/**
 * Share sheet for one outfit: the story card as it will look, and three ways
 * out. Nothing is public until one of them is used.
 */
export function ShareFitSheet({ open, onOpenChange, ...fit }: ShareFitProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Share this fit" description="Friends vote with one tap. No account needed.">
      <ShareFit {...fit} />
    </Sheet>
  );
}

type Action = "share" | "save" | "copy";

function ShareFit({ name, slots, blocks, context }: ShareFitProps) {
  const [shared, setShared] = useState<{ fit: SharedFit; votes: VoteCounts } | null>(null);
  const [firstName, setFirstName] = useState<string | null>(null);
  const [showName, setShowName] = useState(true);
  const [busy, setBusy] = useState<Action | "name" | null>(null);
  const [done, setDone] = useState<Action | null>(null);
  /** The picture is made, but the browser wants a fresh tap before it opens its share sheet. */
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const image = useRef<{ id: string; file: Promise<File> } | null>(null);

  // One look when the sheet opens. Later prop changes do not move the picture.
  const [opened] = useState({ name, slots });
  useEffect(() => {
    let live = true;
    getShareState(opened).then(
      (state) => {
        if (!live) return;
        setFirstName(state.firstName);
        if (state.shared) {
          setShared(state.shared);
          setShowName(state.shared.fit.byline !== null);
        }
      },
      () => {}, // Only extras: sharing still works without them.
    );
    return () => {
      live = false;
    };
  }, [opened]);

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(null), 2200);
    return () => clearTimeout(timer);
  }, [done]);

  const preview = useMemo(() => {
    const worn = blocksForSlots(slots, new Map(blocks.map((block) => [block.id, block])));
    return { pieces: worn, backdrop: backdropOf(worn).id, score: scoreFit(worn, context).total };
  }, [slots, blocks, context]);

  /** The live link, made on first use. */
  async function link(withName = showName): Promise<SharedFit> {
    if (shared && (shared.fit.byline !== null) === (withName && firstName !== null)) return shared.fit;
    const result = await createSharedFit({ name, slots, showName: withName, context });
    if (!result.ok) throw new Error(result.errors[0]);
    setShared((before) => ({ fit: result.fit, votes: before?.fit.id === result.fit.id ? before.votes : { wear: 0, change: 0 } }));
    return result.fit;
  }

  function picture(id: string): Promise<File> {
    if (image.current?.id !== id) {
      const file = fetch(storyPath(id)).then(async (response) => {
        if (!response.ok) throw new Error("The picture did not come out. Try again.");
        return new File([await response.blob()], `fitsss-${id}.png`, { type: "image/png" });
      });
      // A failed download must not stick.
      file.catch(() => (image.current = null));
      image.current = { id, file };
    }
    return image.current.file;
  }

  async function run(action: Action | "name", work: () => Promise<Action | null>) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      setDone(await work());
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? cause.message : "That did not work. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const share = () =>
    run("share", async () => {
      const fit = await link();
      const url = fitUrl(fit.id);
      if (!navigator.share) {
        if (await copyText(url)) return "copy";
        throw new Error("Copying is blocked here. Open the link and copy it from there.");
      }
      const message: ShareData = { title: fit.name, text: "Would you wear it?", url };
      const file = await picture(fit.id).catch(() => null);
      const withImage = file ? { ...message, files: [file] } : message;
      try {
        await navigator.share(navigator.canShare?.(withImage) ? withImage : message);
        setReady(false);
      } catch (cause) {
        const reason = cause instanceof DOMException ? cause.name : "";
        if (reason === "NotAllowedError") setReady(true);
        else if (reason !== "AbortError") throw new Error("Your browser could not share it. Copy the link instead.");
      }
      return null;
    });

  const save = () =>
    run("save", async () => {
      const file = await picture((await link()).id);
      const href = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = file.name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(href), 10_000);
      return "save";
    });

  const copy = () =>
    run("copy", async () => {
      const fit = await link();
      void picture(fit.id).catch(() => {}); // Warm it up: Share or Save often come next.
      if (await copyText(fitUrl(fit.id))) return "copy";
      throw new Error("Copying is blocked here. Use Share instead.");
    });

  function toggleName(next: boolean) {
    setShowName(next);
    // Before there is a link the choice simply waits for it.
    if (!shared) return;
    void run("name", async () => {
      try {
        await link(next);
      } catch (cause) {
        setShowName(!next);
        throw cause;
      }
      return null;
    });
  }

  const working = busy === "share" || busy === "save" || busy === "copy";

  return (
    <div>
      <StoryCard
        name={shared?.fit.name ?? name}
        pieces={preview.pieces}
        backdrop={shared?.fit.backdrop ?? preview.backdrop}
        score={shared?.fit.score ?? preview.score}
        className="mx-auto mt-2 w-[min(54%,calc((90vh-370px)*9/16))] min-w-[150px] rounded-[20px]"
      />

      {firstName || shared ? (
        <InsetGroup className="mt-4 bg-card-2">
          {firstName ? (
            <Row
              title="Show my name"
              subtitle={showName ? `The page says “by ${firstName}”` : "The page stays anonymous"}
              trailing={<Switch checked={showName} onCheckedChange={toggleName} disabled={busy !== null} aria-label="Show my name" />}
            />
          ) : null}
          {shared ? (
            <Row
              href={`/f/${shared.fit.id}`}
              title={totalVotes(shared.votes) ? resultLine(shared.votes) : "The link is live"}
              subtitle={totalVotes(shared.votes) ? "See the votes" : "No votes yet"}
            />
          ) : null}
        </InsetGroup>
      ) : null}

      <p role="alert" className={error ? "mt-3 text-center text-subhead text-destructive" : "sr-only"}>
        {error}
      </p>

      {/* Stays in reach when the picture is taller than the phone. */}
      <div className="sticky -bottom-4 -mx-4 bg-card px-4 pb-4 pt-4">
        <Button className="w-full" onClick={share} disabled={working}>
          {busy === "share" ? "Getting it ready…" : ready ? "Ready. Tap to send" : "Share"}
        </Button>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button variant="secondary" className="px-3" onClick={save} disabled={working}>
            {done === "save" ? <Check size={20} aria-hidden /> : <Download size={20} aria-hidden />}
            {busy === "save" ? "Saving…" : done === "save" ? "Saved" : "Save image"}
          </Button>
          <Button variant="secondary" className="px-3" onClick={copy} disabled={working}>
            {done === "copy" ? <Check size={20} aria-hidden /> : <Link2 size={20} aria-hidden />}
            {busy === "copy" ? "Copying…" : done === "copy" ? "Link copied" : "Copy link"}
          </Button>
        </div>
      </div>
    </div>
  );
}
