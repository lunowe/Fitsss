"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { OFFLINE } from "@/components/closet/attempt";
import { sendPieces, settlePending } from "@/components/closet/pendingSave";
import { Button } from "@/components/ui/button";
import { backdropFor } from "@/domain/backdrops";
import { STARTER_SECTIONS, getStarterPreset, missingForFit, starterInput, type StarterPreset } from "@/domain/starter";
import { countFits } from "@/domain/stylist";
import type { Category } from "@/domain/types";

import { FitCounter } from "./FitCounter";
import { StarterTile } from "./StarterTile";
import { getPicks, getServerPicks, keep, subscribeFor } from "./starterStore";

const NEXT_STEP = {
  top: "Tap a top you own",
  bottom: "Add something for your legs",
  footwear: "Add a pair of shoes",
} as const;

/** Shoes and accessories are wide or small; everything else is tall. */
const ASPECT: Record<Category, string> = {
  top: "aspect-[1/1.12]",
  bottom: "aspect-[1/1.42]",
  fullbody: "aspect-[1/1.42]",
  footwear: "aspect-[1/0.92]",
  layer: "aspect-[1/1.12]",
  outerwear: "aspect-[1/1.24]",
  accessory: "aspect-square",
};

/** Papers are seeded so that no tile matches the one beside or above it. */
const PAPER_KEYS = new Map<string, string>();
{
  const papers: string[] = [];
  for (const { presets } of STARTER_SECTIONS) {
    for (const [i, preset] of presets.entries()) {
      const hex = starterInput(preset).color.hex;
      const taken = [i % 3 ? papers.at(-1) : undefined, papers.at(-3), papers.at(-2)];
      let key = preset.id;
      for (let n = 0; n < 24 && taken.includes(backdropFor([hex], key).id); n++) key = `${preset.id}${n}`;
      PAPER_KEYS.set(preset.id, key);
      papers.push(backdropFor([hex], key).id);
    }
  }
}

const pieces = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "piece" : "pieces"}`;

/**
 * "What do you own?" A wall of garments to tap. The count of possible fits is
 * the reward for every tap, and the button always says what comes next.
 */
export function StarterWall({ userId, existing }: { userId: string; existing: Category[] }) {
  const router = useRouter();
  const subscribe = useMemo(() => subscribeFor(userId), [userId]);
  const picks = useSyncExternalStore(subscribe, getPicks, getServerPicks);
  const [saving, setSaving] = useState(false);
  const sections = useRef(new Map<Category, HTMLElement>());

  const chosen = Object.keys(picks)
    .map(getStarterPreset)
    .filter((p): p is StarterPreset => p !== undefined);
  const owned = [
    ...existing.map((category) => ({ category })),
    ...STARTER_SECTIONS.flatMap(({ category, presets }) => presets.filter((p) => p.id in picks).map(() => ({ category }))),
  ];
  const fits = countFits(owned);
  const missing = missingForFit(owned.map((p) => p.category));
  const started = owned.length > 0;

  function showMissing() {
    if (!missing) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    sections.current.get(missing)?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }

  async function finish() {
    setSaving(true);
    const idOf = (preset: StarterPreset) => `${preset.id}/${picks[preset.id]}`;
    const stored = await settlePending(`starter:${userId}`);
    const left = chosen.filter((preset) => !stored?.has(idOf(preset)));
    if (stored?.size) keep(left.map((preset) => preset.id));
    const result =
      stored && (await sendPieces(`starter:${userId}`, left.map((preset) => ({ id: idOf(preset), input: starterInput(preset, picks[preset.id]) }))));
    if (!result) {
      setSaving(false);
      toast.error(OFFLINE);
      return;
    }
    // Whatever was refused stays on the wall, still tapped.
    keep(result.failed.map((f) => left[f.index].id));
    if (result.failed.length) {
      setSaving(false);
      toast.error(result.failed[0].errors[0] ?? "Some pieces were not saved. Try again.");
      return;
    }
    router.push(existing.length ? "/closet" : "/today");
  }

  return (
    <main className="mx-auto w-full max-w-[480px] pb-[calc(env(safe-area-inset-bottom)+110px)]">
      <header className="sticky top-0 z-30 bg-bg px-4 pt-[env(safe-area-inset-top)]">
        <div className="flex h-[112px] flex-col justify-end pb-3">
          <h1 className={started ? "sr-only" : "text-display wear-regular whitespace-nowrap text-[clamp(26px,8.5vw,40px)]"}>
            What do you own?
          </h1>
          {started ? (
            <FitCounter
              value={fits || owned.length}
              unit={fits ? (fits === 1 ? "fit" : "fits") : owned.length === 1 ? "piece" : "pieces"}
            />
          ) : null}
          <p className="mt-1 text-subhead text-label-2">
            {!started
              ? "Tap everything that is close enough."
              : fits
                ? `${pieces(owned.length)}. Dots change the color.`
                : "Dots change the color."}
          </p>
          <p className="sr-only" aria-live="polite">
            {started ? `${pieces(owned.length)}, ${fits.toLocaleString("en-US")} ${fits === 1 ? "fit" : "fits"}` : ""}
          </p>
        </div>
        <Link
          href={existing.length ? "/closet" : "/closet/add"}
          className="absolute right-4 top-[env(safe-area-inset-top)] flex h-11 items-center text-subhead text-tint active:opacity-60"
        >
          {existing.length ? "Close" : "Skip"}
        </Link>
      </header>

      <div className="space-y-7 px-4 pt-1">
        {STARTER_SECTIONS.map((section) => (
          <section
            key={section.category}
            ref={(node) => {
              if (node) sections.current.set(section.category, node);
              else sections.current.delete(section.category);
            }}
            className="scroll-mt-[calc(env(safe-area-inset-top)+116px)]"
          >
            <h2 className="mb-2.5 text-title-3">{section.title}</h2>
            <ul className="grid grid-cols-3 gap-2">
              {section.presets.map((preset) => (
                <StarterTile
                  key={preset.id}
                  preset={preset}
                  picked={picks[preset.id]}
                  paperKey={PAPER_KEYS.get(preset.id) ?? preset.id}
                  className={ASPECT[section.category]}
                />
              ))}
            </ul>
          </section>
        ))}
        <p className="px-4 pb-2 text-center text-subhead text-label-2">
          Something special missing?{" "}
          <Link href="/closet/add" className="inline-block py-3 text-tint active:opacity-60">
            Add it piece by piece
          </Link>
        </p>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[480px] px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-2">
          {missing ? (
            <Button variant="secondary" className="w-full text-label" onClick={showMissing}>
              {NEXT_STEP[missing]}
            </Button>
          ) : (
            <Button className="w-full" onClick={finish} disabled={saving || chosen.length === 0}>
              {saving ? (
                <>
                  <Loader2 size={18} className="animate-spin" aria-hidden /> Hanging everything up
                </>
              ) : existing.length ? (
                chosen.length ? (
                  `Add ${pieces(chosen.length)}`
                ) : (
                  "Tap a piece to add it"
                )
              ) : (
                "See my first fit"
              )}
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
