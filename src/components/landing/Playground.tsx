"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Shuffle } from "lucide-react";

import { Wordmark } from "@/components/brand/Wordmark";
import { ScoreBadge } from "@/components/outfit/Score";
import type { Shape } from "@/components/outfit/layout-core";
import type { Block } from "@/domain";

import { DemoFit } from "./DemoFit";
import { demoTurn, type Shown } from "./demo-turn";
import { Justified } from "./Justified";

/**
 * The hero is the product. The page is the paper: every shuffle recolours the
 * whole viewport and drops a new fit straight onto it. No account needed.
 */
export function Playground({ closet, shapes, first }: { closet: Block[]; shapes: Record<string, Shape>; first: Shown }) {
  const [current, setCurrent] = useState(first);
  const [leaving, setLeaving] = useState<Shown | null>(null);
  const [touched, setTouched] = useState(false);
  const touchedRef = useRef(false);
  const turn = useRef(first.key);

  const shuffle = useCallback(() => {
    turn.current += 1;
    const next = turn.current;
    setCurrent((shown) => {
      setLeaving(shown);
      return demoTurn(closet, next, shown.paper.id);
    });
  }, [closet]);

  /* One opening flourish: three fits in quick succession, then it is your turn. */
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers = [1100, 1900, 2700].map((at) => setTimeout(() => !touchedRef.current && shuffle(), at));
    return () => timers.forEach(clearTimeout);
  }, [shuffle]);

  function play() {
    touchedRef.current = true;
    setTouched(true);
    navigator.vibrate?.(12);
    shuffle();
  }

  const { paper, score } = current;
  return (
    <section
      className="relative overflow-hidden transition-colors duration-200 ease-out"
      style={{ backgroundColor: paper.hex, color: paper.ink }}
    >
      <header className="mx-auto flex max-w-[1240px] items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+16px)] md:px-10 md:pt-7">
        <Wordmark className="text-[30px] md:text-[36px]" />
        <nav className="flex items-center gap-2">
          <Link href="/login" className="flex h-11 items-center px-3 text-subhead font-semibold">
            Sign in
          </Link>
        </nav>
      </header>

      <div className="mx-auto grid max-w-[1240px] items-center gap-x-14 px-5 pb-7 md:min-h-[calc(100svh-90px)] md:grid-cols-[1.1fr_1fr] md:px-10 md:pb-10">
        <div className="pt-4 md:row-span-2 md:pt-0">
          <Justified as="h1" size={16.96} lines={HEADLINE} />
          <p className="mt-6 hidden max-w-[34ch] text-[20px] leading-[1.4] md:block">
            Tap in the clothes you already have. Shuffle them into outfits that work, for today’s weather, in one tap. No photos.
          </p>
          <div className="mt-8 hidden gap-3 md:flex">
            <ShuffleButton onClick={play} />
            <StartLink />
          </div>
        </div>

        <div className="relative mx-auto mt-3 w-full max-w-[min(100%,max(150px,calc((100svh-425px)*0.8)))] md:mt-0 md:max-w-[min(100%,max(320px,calc((100svh-250px)*0.8)))]">
          {leaving ? (
            <DemoFit key={`out-${leaving.key}`} closet={closet} shapes={shapes} slots={leaving.slots} motion="out" className="!absolute inset-0" />
          ) : null}
          <DemoFit key={current.key} closet={closet} shapes={shapes} slots={current.slots} motion="in" />
        </div>

        <div className="mt-2 flex items-end justify-between gap-4 md:col-start-2 md:mt-0 md:self-end" aria-live={touched ? "polite" : "off"}>
          <p className="text-display wear-regular text-[24px] leading-none md:text-[34px]">{current.name}</p>
          <div className="shrink-0 text-right">
            <ScoreBadge score={score.total} className="text-[48px] leading-[0.8] md:text-[72px]" />
            <p className="mt-1.5 text-subhead font-semibold">{score.verdict}</p>
          </div>
        </div>

        <div className="mt-5 flex gap-2.5 md:hidden">
          <ShuffleButton onClick={play} />
          <StartLink />
        </div>
      </div>
    </section>
  );
}

const HEADLINE = [
  ["You own", 122.5],
  ["more outfits", 76],
  ["than you think", 68.5],
] as const;

function ShuffleButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex h-16 flex-1 items-center justify-center gap-3 rounded-full bg-black px-4 md:px-7 text-[18px] font-bold text-white transition-transform duration-150 ease-out active:scale-[0.96] md:flex-none"
    >
      <Shuffle size={22} strokeWidth={2.6} aria-hidden />
      Shuffle
    </button>
  );
}

function StartLink() {
  return (
    <Link
      href="/register"
      className="flex h-16 flex-1 items-center justify-center whitespace-nowrap rounded-full bg-white px-4 md:px-7 text-[18px] font-bold text-black transition-transform duration-150 ease-out active:scale-[0.96] md:flex-none"
    >
      Fill my closet
    </Link>
  );
}
