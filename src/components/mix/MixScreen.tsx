"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition, type PointerEvent, type ReactNode } from "react";
import { Bookmark, BookmarkCheck, CalendarCheck, Check, Lock, LockOpen, Plus, Share, Shuffle, Undo2, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";

import { OutfitPieceList, ScoreBreakdown, backdropOf } from "@/components/outfit";
import { ShareFitSheet } from "@/components/share/ShareFitSheet";
import { Sheet } from "@/components/shell";
import { getServerWeatherSnapshot, getWeatherSnapshot, subscribeWeather } from "@/components/today/prefs";
import { countFits, nameOutfit, seededRandom, type Block } from "@/domain";
import { cn } from "@/lib/utils";
import { markWorn, saveLook } from "@/server/looks";

import { MixEngine } from "./engine";
import { Paper, type PaperSheet } from "./Paper";
import {
  REELS,
  mixKey,
  pickMix,
  piecesOf,
  railsOf,
  scoreMix,
  slotsOf,
  wornBlocks,
  type Mix,
  type Rails,
  type ReelId,
} from "./pick";
import { Reels } from "./Reels";
import { ScoreCounter } from "./Score";
import { resumeSession } from "./session";

const REEL_NAMES: Record<ReelId, string> = { jacket: "Jacket", upper: "Top", bottom: "Bottom", shoes: "Shoes" };
/** A fit this good gets a little celebration. */
const JACKPOT = 94;

const buzz = (pattern: number | number[]) => {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Not every browser allows it, and nothing depends on it.
  }
};

/** Only secure pages have `randomUUID`; a phone on the dev server's LAN address is not one. */
const newId = () => globalThis.crypto?.randomUUID?.() ?? `mix-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/** The closet as a slot machine. `seed` makes the first fit the same on server and client. */
export function MixScreen({ blocks, seed }: { blocks: Block[]; seed: number }) {
  const closet = blocks.map((b) => `${b.id}:${new Date(b.updatedAt).getTime()}`).join();
  return <Mixer key={closet} closet={closet} blocks={blocks} seed={seed} />;
}

function firstMix(rails: Rails, seed: number): Mix {
  const mix: Mix = { jacket: 0, upper: 0, bottom: 0, shoes: 0, jacketOn: false };
  return pickMix(rails, { current: mix, rand: seededRandom(seed), wildChance: 0 }).mix;
}

function Mixer({ closet, blocks, seed }: { closet: string; blocks: Block[]; seed: number }) {
  const [rails] = useState(() => railsOf(blocks));
  const [byId] = useState(() => new Map(blocks.map((b) => [b.id, b])));
  const [session] = useState(() => resumeSession(closet, () => firstMix(rails, seed)));
  const weather = useSyncExternalStore(subscribeWeather, getWeatherSnapshot, getServerWeatherSnapshot);

  const [mix, setMix] = useState(session.mix);
  const [held, setHeld] = useState(session.held);
  const [historyLength, setHistoryLength] = useState(session.history.length);
  /** Set while the reels spin: the score they will stop on, and how many have. */
  const [roll, setRoll] = useState<{ aim: number; reels: number; stopped: number } | null>(null);
  const rolling = roll !== null;
  const [wildKey, setWildKey] = useState<string | null>(null);
  const [turns, setTurns] = useState(0);
  const [sheet, setSheet] = useState<"score" | "share" | null>(null);
  const [saving, startSaving] = useTransition();
  /** Bumped when `session.saved` or `session.worn` change. */
  const [, setSavedCount] = useState(0);

  const worn = wornBlocks(rails, mix);
  const key = mixKey(rails, mix);
  const score = scoreMix(rails, mix, weather);
  const slots = slotsOf(worn);
  const name = nameOutfit(slots, byId);
  const pieces = piecesOf(rails, mix);
  const wild = wildKey === key;
  // Every stop pays out a share of the score, the last one the rest.
  const counted = roll ? Math.round((roll.aim * roll.stopped * 0.75) / roll.reels) : score.total;

  /* The paper waits for the clothes: it changes when a fit lands. */
  const [paper, setPaper] = useState<PaperSheet>(() => ({ backdrop: backdropOf(wornBlocks(rails, session.mix)), from: "top" }));
  const ink = paper.backdrop.ink;
  const flip = ink === "#000000" ? "#ffffff" : "#000000";

  const [engine] = useState(() => new MixEngine(rails, session.mix, { onLand: () => {}, onPass: () => {}, onCommit: () => {} }));

  /** Records a fit the reels came to rest on. */
  const commit = useCallback(
    (next: Mix, from: PaperSheet["from"] = "top") => {
      const nextKey = mixKey(rails, next);
      setMix(next);
      setPaper((p) => {
        const backdrop = backdropOf(wornBlocks(rails, next));
        return backdrop.id === p.backdrop.id ? p : { backdrop, from };
      });
      if (nextKey === mixKey(rails, session.mix)) return;
      session.record(next, nextKey);
      setHistoryLength(session.history.length);
    },
    [rails, session],
  );

  const swipeFrom = useRef<PaperSheet["from"]>("top");
  /** The next stop is the end of a shuffle, not of a swipe. */
  const spun = useRef(false);

  useEffect(() => {
    engine.setEvents({
      onLand: (_reel, left) => {
        buzz(left ? 14 : [22, 30, 10]);
        setRoll((r) => r && { ...r, stopped: r.reels - left });
      },
      onPass: (next) => {
        setRoll(null);
        setMix(next);
      },
      onCommit: (next) => {
        setRoll(null);
        commit(next, swipeFrom.current);
        swipeFrom.current = "top";
        if (spun.current) {
          spun.current = false;
          if (scoreMix(rails, next, weather).total >= JACKPOT) engine.hop(REELS, 110);
        }
      },
    });
  }, [engine, commit, rails, weather]);
  const stageRef = useRef<HTMLDivElement>(null);
  const figureRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    engine.setHeld(session.held);
    return engine.attach(stageRef.current!, figureRef.current!);
  }, [engine, session]);

  /* ---------------------------------------------------------------- */
  /* Actions                                                           */
  /* ---------------------------------------------------------------- */

  const shuffle = useCallback(() => {
    const current = engine.mix;
    const next = pickMix(rails, { current, held: engine.held, recent: session.recent, weather });
    setTurns((n) => n + 1);
    buzz(8);
    spun.current = true;
    const reels = engine.spin(next.mix);
    if (reels) {
      setWildKey(next.wild ? mixKey(rails, next.mix) : null);
      setRoll(engine.spinning ? { aim: next.score.total, reels, stopped: 0 } : null);
    } else {
      spun.current = false;
      for (const id of REELS) if (engine.held.has(id)) engine.shake(id);
    }
  }, [engine, rails, session, weather]);

  function undo() {
    buzz(8);
    spun.current = false;
    // Mid-spin, undo just calls the spin off.
    const back = engine.spinning ? session.mix : session.undo();
    if (!back) return;
    setHistoryLength(session.history.length);
    setRoll(null);
    engine.goTo(back);
    commit(back, "right");
  }

  function toggleHeld(id: ReelId) {
    buzz(10);
    const next = new Set(held);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setHeld(next);
    session.hold(next);
    engine.setHeld(next);
    engine.hop([id], 46);
  }

  function toggleJacket() {
    buzz(10);
    const now = engine.mix;
    let next: Mix = { ...now, jacketOn: !now.jacketOn };
    if (next.jacketOn && rails.jacket.length > 1) {
      // Reach for a jacket that goes with what is already on.
      const others = new Set<ReelId>(["upper", "bottom", "shoes"]);
      next = pickMix(rails, { current: next, held: others, weather, wildChance: 0 }).mix;
    }
    if (!next.jacketOn && held.has("jacket")) toggleHeld("jacket");
    engine.setJacket(next.jacketOn, next.jacket);
    if (!engine.spinning) commit(next);
  }

  function save(wear: boolean) {
    if (saving || rolling || (!wear && saved)) return;
    startSaving(async () => {
      try {
        // Asked again even when it was saved here before: the server answers with the look
        // that is there, or saves it anew when it was removed in Looks since.
        const [lead, second] = score.parts;
        const look = await saveLook({
          outfit: { id: newId(), name, slots, why: `${lead.note} ${second.note}` },
          ...(weather ? { weather } : {}),
        });
        if (!look.ok) throw new Error(look.errors[0]);
        const id = look.look.id;
        session.saved.set(key, id);
        if (wear) {
          const result = await markWorn(id);
          if (!result.ok) throw new Error(result.errors[0]);
          session.worn.set(key, id);
        }
        setSavedCount((n) => n + 1);
        buzz([12, 40, 12]);
        engine.hop();
      } catch (error) {
        const message = error instanceof Error && error.message ? error.message : "Try again in a moment.";
        toast(`That did not save. ${message}`, { position: "top-center" });
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* Hands and keys                                                    */
  /* ---------------------------------------------------------------- */

  const press = useRef<{ id: ReelId; pointer: number; x: number; y: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);

  function onPointerDown(id: ReelId, e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || press.current) return;
    press.current = { id, pointer: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const p = press.current;
    if (!p || p.pointer !== e.pointerId) return;
    if (!p.moved) {
      if (Math.abs(e.clientX - p.x) < 5) return;
      p.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      spun.current = false;
      engine.grab(p.id, e.clientX, e.timeStamp);
    }
    engine.move(e.clientX, e.timeStamp);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    const p = press.current;
    if (!p || p.pointer !== e.pointerId) return;
    press.current = null;
    if (p.moved) {
      swipeFrom.current = e.clientX < p.x ? "right" : "left";
      engine.release(e.timeStamp);
      return;
    }
    if (e.type === "pointercancel" || !stageRef.current) return;
    const box = stageRef.current.getBoundingClientRect();
    const side = (e.clientX - box.left) / box.width;
    if (side < 0.2 || side > 0.8) {
      swipeFrom.current = side < 0.2 ? "left" : "right";
      engine.nudge(p.id, side < 0.2 ? -1 : 1);
      lastTap.current = 0;
    } else if (e.timeStamp - lastTap.current < 320) {
      lastTap.current = 0;
      setSheet("score");
    } else {
      lastTap.current = e.timeStamp;
      engine.hop([p.id]);
    }
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== " " || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      const target = e.target as HTMLElement;
      // Buttons, links and open sheets keep their own space bar.
      if (target.closest("button, a, input, textarea, select, [role=dialog]")) return;
      e.preventDefault();
      shuffle();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shuffle]);

  /* ---------------------------------------------------------------- */
  /* Screen                                                            */
  /* ---------------------------------------------------------------- */

  const total = countFits(blocks);
  const saved = session.saved.has(key);
  const wornToday = session.worn.has(key);
  const active = (id: ReelId) => (id === "jacket" ? mix.jacketOn : id === "bottom" ? pieces.bottom !== undefined : true);

  return (
    <div
      className="relative select-none overflow-clip pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom))] transition-colors duration-200"
      style={{ color: ink }}
    >
      <Paper sheet={paper} />
      <h1 className="sr-only">Mix</h1>

      <div className="relative mx-auto flex h-[calc(100dvh-var(--tabbar-h)-env(safe-area-inset-bottom))] min-h-[440px] w-full max-w-[480px] flex-col pt-[env(safe-area-inset-top)]">
        {/* Score */}
        <div className="relative z-20 flex h-[76px] shrink-0 items-center gap-3 px-4 pt-2 [@media(max-width:350px)]:gap-2 [@media(max-width:350px)]:px-3 [@media(max-height:640px)]:h-[60px]">
          <button
            type="button"
            onClick={() => setSheet("score")}
            aria-label={rolling ? "Shuffling" : `Fit score ${score.total}, ${score.verdict}. See why`}
            className="flex min-w-0 flex-1 items-center gap-[inherit] text-left transition-transform duration-150 ease-out active:scale-[0.97]"
          >
            <ScoreCounter score={counted} className="shrink-0 text-[64px] [@media(max-width:350px)]:text-[46px]" />
            <span
              className={cn("min-w-0 transition-[opacity,transform] duration-200 ease-out", rolling && "translate-y-1 opacity-0")}
              aria-hidden
            >
              <span className="block truncate text-headline [@media(max-width:350px)]:text-subhead [@media(max-width:350px)]:font-semibold">{wild ? "Wild card" : score.verdict}</span>
              <span className="line-clamp-2 text-balance text-[14px] leading-[17px]">{name}</span>
            </span>
          </button>
          {rails.jacket.length ? (
            <button
              type="button"
              onClick={toggleJacket}
              aria-pressed={mix.jacketOn}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-white pl-3 pr-4 text-subhead [@media(max-width:350px)]:gap-1 [@media(max-width:350px)]:pl-2.5 [@media(max-width:350px)]:pr-3 font-semibold text-black transition-transform duration-150 ease-out active:scale-[0.96] aria-pressed:bg-black aria-pressed:text-white"
            >
              {mix.jacketOn ? <X size={18} strokeWidth={2.4} aria-hidden /> : <Plus size={18} strokeWidth={2.4} aria-hidden />}
              Jacket
            </button>
          ) : null}
        </div>

        {/* The body */}
        <div ref={stageRef} className="relative min-h-0 flex-1">
          <div ref={figureRef} className="absolute inset-0" style={{ transformOrigin: "50% 0", visibility: "hidden" }} aria-hidden>
            <Reels engine={engine} />
          </div>
          {REELS.filter((id) => rails[id].length).map((id) => {
            const on = active(id);
            const rail = rails[id];
            const block = rail[mix[id]];
            return (
              <div
                key={id}
                ref={(el) => engine.setZone(id, el)}
                role="spinbutton"
                tabIndex={on ? 0 : -1}
                aria-label={REEL_NAMES[id]}
                aria-valuemin={1}
                aria-valuemax={rail.length}
                aria-valuenow={mix[id] + 1}
                aria-valuetext={`${block.label}${held.has(id) ? ", held" : ""}`}
                aria-hidden={!on}
                className={cn(
                  "absolute inset-x-0 z-10 cursor-grab touch-pan-y rounded-2xl focus-visible:outline-current active:cursor-grabbing",
                  !on && "pointer-events-none",
                )}
                onPointerDown={(e) => onPointerDown(id, e)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={(e) => {
                  const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
                  if (!by) return;
                  e.preventDefault();
                  swipeFrom.current = by > 0 ? "right" : "left";
                  engine.nudge(id, by);
                }}
              />
            );
          })}
          {REELS.filter((id) => rails[id].length > 1).map((id) => {
            const on = active(id);
            const locked = held.has(id);
            return (
              <div
                key={id}
                ref={(el) => engine.setLock(id, el)}
                className="absolute right-1.5 top-0 z-20 h-0 w-11 transition-transform duration-300 ease-out"
              >
                <button
                  type="button"
                  onClick={() => toggleHeld(id)}
                  aria-pressed={locked}
                  aria-label={`Hold ${REEL_NAMES[id].toLowerCase()}`}
                  tabIndex={on ? 0 : -1}
                  aria-hidden={!on}
                  className={cn(
                    "group -mt-[22px] flex size-11 items-center justify-center transition-[opacity,scale] duration-200 ease-out active:scale-90",
                    !on && "pointer-events-none scale-50 opacity-0",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-9 items-center justify-center rounded-full transition-transform duration-200 ease-(--ease-land)",
                      locked ? "scale-110 bg-black text-white" : "bg-white text-black",
                    )}
                  >
                    {locked ? <Lock size={17} strokeWidth={2.4} aria-hidden /> : <LockOpen size={17} strokeWidth={2} aria-hidden />}
                  </span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Thumb reach */}
        <div className="relative z-20 shrink-0 px-4 pb-2.5 pt-2">
          <div className="flex items-start justify-between">
            <Action Icon={Undo2} label="Undo" onClick={undo} disabled={!historyLength && !rolling} />
            <Action
              Icon={saved ? BookmarkCheck : Bookmark}
              label={saved ? "Saved" : "Save"}
              onClick={() => save(false)}
              on={saved}
            />
            <button
              type="button"
              onClick={shuffle}
              aria-label="Shuffle"
              className="-mt-1 flex size-[84px] shrink-0 items-center justify-center rounded-full transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.9] [@media(max-height:640px)]:size-[72px]"
              style={{ backgroundColor: ink, color: flip }}
            >
              <Shuffle
                size={36}
                strokeWidth={2.6}
                aria-hidden
                className="transition-transform duration-700 ease-(--ease-land) motion-reduce:transition-none"
                style={{ transform: `rotate(${turns * 360}deg)` }}
              />
            </button>
            <Action Icon={Share} label="Share" onClick={() => !rolling && setSheet("share")} />
            <Action
              Icon={wornToday ? Check : CalendarCheck}
              label={wornToday ? "Wearing" : "Wear"}
              onClick={() => save(true)}
              disabled={wornToday}
              on={wornToday}
            />
          </div>
          <p className="mt-1 text-center text-footnote tabular-nums">
            1 of {total.toLocaleString("en-US")} {total === 1 ? "fit" : "fits"} in your closet
          </p>
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {rolling ? "Shuffling" : `${name}: ${worn.map((b) => b.label).join(", ")}. ${score.total}, ${score.verdict}`}
      </p>

      <Sheet
        open={sheet === "score"}
        onOpenChange={(open) => setSheet(open ? "score" : null)}
        title={
          <span className="flex items-center gap-3">
            <ScoreCounter score={score.total} className="text-[52px]" />
            <span>{score.verdict}</span>
          </span>
        }
        description={name}
      >
        <ScoreBreakdown score={score} className="pt-2" />
        <OutfitPieceList blocks={worn} slots={slots} className="mt-6" />
      </Sheet>
      <ShareFitSheet
        open={sheet === "share"}
        onOpenChange={(open) => setSheet(open ? "share" : null)}
        name={name}
        slots={slots}
        blocks={worn}
      />
    </div>
  );
}

function Action({
  Icon,
  label,
  onClick,
  disabled = false,
  on = false,
}: {
  Icon: LucideIcon;
  label: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  on?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="group flex w-[52px] flex-col items-center gap-1 pt-1 [@media(max-height:640px)]:pt-0"
    >
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-full transition-[transform,opacity] duration-150 ease-out group-active:scale-90 ",
          !on && "group-disabled:opacity-60",
          on ? "bg-black text-white" : "bg-white text-black",
        )}
      >
        <Icon size={22} strokeWidth={2.2} aria-hidden />
      </span>
      <span className="text-[12px] font-semibold leading-4">{label}</span>
    </button>
  );
}
