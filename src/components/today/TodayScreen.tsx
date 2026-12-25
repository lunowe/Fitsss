"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Check, ImageIcon, Luggage, Send, Shuffle, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";

import { WornMoment } from "@/components/log/WornMoment";
import { ScoreBreakdown } from "@/components/outfit";
import { ShareFitSheet } from "@/components/share/ShareFitSheet";
import { BottomBar, Chip, ChipRow, InsetGroup, Row, RowIcon, Sheet } from "@/components/shell";
import { WeekBanner } from "@/components/week/WeekBanner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DISLIKE_REASONS,
  WEATHER_CONDITION_LABELS,
  blocksForSlots,
  getOccasion,
  scoreFit,
  type Block,
  type GenerationResult,
  type Outfit,
  type WeatherSnapshot,
} from "@/domain";
import { streakAfterToday, type Streak } from "@/domain/log";
import { recordOutfitEvent } from "@/server/feedback";
import { generateOutfits, swapSlot } from "@/server/generate";
import { forgetWear } from "@/components/mix/session";
import { markWorn, saveLook, undoWorn } from "@/server/looks";
import { getWeather } from "@/server/weather";
import type { WeekBannerData } from "@/server/week-queries";

import { OutfitCarousel } from "./OutfitCarousel";
import { PinnedRow, type PinnedBlock } from "./PinnedRow";
import { SwapSheet } from "./SwapSheet";
import { EMPTY_CARD_STATE, TodayOutfitCard, type OutfitCardState } from "./TodayOutfitCard";
import { TuneSheet, type StyleOption } from "./TuneSheet";
import { WeatherSheet, draftFrom, type WeatherDraft } from "./WeatherSheet";
import { CONDITION_ICON } from "./conditions";
import {
  DEFAULT_PREFS,
  getPrefs,
  getServerPrefs,
  getServerWeatherSnapshot,
  getWeatherSnapshot,
  setCachedWeather,
  setPrefs,
  subscribePrefs,
  subscribeWeather,
  type TodayPrefs,
} from "./prefs";

const OFFLINE = "No connection. Try again in a moment.";
const GEOLOCATION = { timeout: 8000, maximumAge: 30 * 60 * 1000 };

/** Never rejects: a refused or timed-out prompt is just "no position". */
function currentPosition(): Promise<GeolocationPosition | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), GEOLOCATION);
  });
}

async function locationAlreadyAllowed(): Promise<boolean> {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false;
  }
}

/** The forecast for where the device is, or null. Caches what it finds. */
async function fetchForecast(): Promise<WeatherSnapshot | null> {
  const position = await currentPosition();
  if (!position) return null;
  try {
    const forecast = await getWeather({ lat: position.coords.latitude, lon: position.coords.longitude });
    if (!forecast.ok) return null;
    setCachedWeather(forecast.weather);
    return forecast.weather;
  } catch {
    return null;
  }
}

/**
 * Today: a fit is already on screen when you arrive. Swipe for another, tap a
 * garment to swap it, tap once to wear it. Weather, occasion and style are
 * there to correct the stylist, never a form to fill in first.
 */
export function TodayScreen({
  blocks,
  styles,
  latest,
  fresh,
  season,
  pinnedBlock = null,
  tasteEvents = 0,
  streak,
  week,
}: {
  blocks: Block[];
  styles: StyleOption[];
  latest: GenerationResult | null;
  /** Whether `latest` is from today, in the user's time zone. */
  fresh: boolean;
  /** The weather to assume until we know better. */
  season: WeatherSnapshot;
  /** Piece to build every outfit around, from `?pin=` on the URL. */
  pinnedBlock?: PinnedBlock | null;
  /** How many of the user's choices shape these outfits. */
  tasteEvents?: number;
  /** Days in a row with something worn, before today's tap. */
  streak: Streak;
  week: WeekBannerData;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [acting, startAction] = useTransition();

  const storedPrefs = useSyncExternalStore(subscribePrefs, getPrefs, getServerPrefs);
  const [picked, setPicked] = useState<TodayPrefs | null>(null);
  const prefs = picked ?? storedPrefs ?? DEFAULT_PREFS;
  const styleId = styles.some((style) => style.id === prefs.styleId) ? prefs.styleId : null;
  const occasion = prefs.occasion;
  const [steer, setSteer] = useState("");

  const knownWeather = useSyncExternalStore(subscribeWeather, getWeatherSnapshot, getServerWeatherSnapshot);
  const weather = knownWeather ?? season;
  const [locating, setLocating] = useState(false);
  const [draft, setDraft] = useState<WeatherDraft>(() => draftFrom(season));

  /* A pin changes every outfit, and yesterday's set is not today's. */
  const [result, setResult] = useState<GenerationResult | null>(fresh && !pinnedBlock ? latest : null);
  const [revealed, setRevealed] = useState(false);
  const [index, setIndex] = useState(0);
  const [cards, setCards] = useState<Record<string, OutfitCardState>>({});
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const [sheet, setSheet] = useState<"weather" | "tune" | "score" | "share" | "nope" | null>(null);
  /** The outfit being celebrated, with the streak as it stood when it was worn. */
  const [reward, setReward] = useState<{ outfit: Outfit; lookId: string; streak: Streak } | null>(null);
  const [rewardOpen, setRewardOpen] = useState(false);
  const [swapping, setSwapping] = useState<Block | null>(null);
  const toggle = (name: NonNullable<typeof sheet>) => (open: boolean) => setSheet(open ? name : null);

  function choose(next: TodayPrefs) {
    setPicked(next);
    setPrefs(next);
  }

  /* Plain shuffles use the built-in stylist, which answers at once. Asking for
     something in particular is what the language model is for. */
  function generate(options: { weather?: WeatherSnapshot; asked?: boolean; pin?: string | null } = {}) {
    const pin = options.pin === undefined ? pinnedBlock?.id : (options.pin ?? undefined);
    setError(null);
    startTransition(async () => {
      try {
        const response = await generateOutfits(
          {
            styleId: styleId ?? undefined,
            occasion,
            weather: options.weather ?? weather,
            steer: steer.trim() || undefined,
            count: 3,
            pinned: pin ? [pin] : [],
            excluded: [],
          },
          { builtIn: !options.asked },
        );
        if (!response.ok) {
          setError({ code: response.code, message: response.error });
          return;
        }
        setResult(response.result);
        setRevealed(true);
        setIndex(0);
        setCards({});
      } catch {
        toast(OFFLINE);
      }
    });
  }

  /* On arrival: use the forecast if the user has already allowed it, and make
     sure there is a fit on screen. Runs once per pin. */
  const greeted = useRef<string | null>(null);
  useEffect(() => {
    const key = pinnedBlock?.id ?? "none";
    if (greeted.current === key) return;
    greeted.current = key;
    // After this commit: a server action sent while the router is still
    // mounting is an error.
    setTimeout(async () => {
      let now = getWeatherSnapshot();
      if (!now && (await locationAlreadyAllowed())) now = await fetchForecast();
      if (!fresh || !latest || pinnedBlock) generate({ weather: now ?? season });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a greeting, not a subscription
  }, [pinnedBlock?.id]);

  const outfits = result?.outfits ?? [];
  const current: Outfit | undefined = outfits[Math.min(index, outfits.length - 1)];
  const state = (current && cards[current.id]) ?? EMPTY_CARD_STATE;
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const context = { occasion: result?.request.occasion ?? occasion, weather: result?.request.weather ?? weather };
  const scoreOf = (outfit: Outfit) => scoreFit(blocksForSlots(outfit.slots, byId), context);

  const patch = (id: string, next: Partial<OutfitCardState>) =>
    setCards((all) => ({ ...all, [id]: { ...EMPTY_CARD_STATE, ...all[id], ...next } }));

  /** Runs one thing against the server and says so when it cannot. */
  function act(work: () => Promise<void>) {
    startAction(async () => {
      try {
        await work();
      } catch {
        toast(OFFLINE);
      }
    });
  }

  async function ensureSaved(outfit: Outfit): Promise<string | null> {
    const known = cards[outfit.id]?.lookId;
    if (known) return known;
    const saved = await saveLook({
      outfit,
      styleId: result?.request.styleId,
      occasion: result?.request.occasion,
      weather: result?.request.weather,
      generationId: result?.id,
    });
    if (!saved.ok) {
      toast(saved.errors[0] ?? "Could not save this fit");
      return null;
    }
    patch(outfit.id, { saved: true, lookId: saved.look.id });
    return saved.look.id;
  }

  function save(outfit: Outfit) {
    if (cards[outfit.id]?.saved) return;
    act(async () => {
      if (await ensureSaved(outfit)) toast("Saved to Looks");
    });
  }

  function wear(outfit: Outfit) {
    act(async () => {
      const lookId = await ensureSaved(outfit);
      if (!lookId) return;
      const worn = await markWorn(lookId);
      if (!worn.ok) {
        toast(worn.errors[0] ?? "Could not log this fit");
        return;
      }
      navigator.vibrate?.(18);
      patch(outfit.id, { worn: true });
      setReward({ outfit, lookId, streak: streakAfterToday(streak) });
      setRewardOpen(true);
    });
  }

  function takeBack() {
    if (!reward) return;
    const { outfit, lookId } = reward;
    setRewardOpen(false);
    act(async () => {
      await undoWorn(lookId);
      forgetWear(lookId);
      patch(outfit.id, { worn: false });
      router.refresh();
    });
  }

  function swap(from: Block, to: Block) {
    if (!current || !result) return;
    if (from.id === to.id) return setSwapping(null);
    const before = current;
    act(async () => {
      const response = await swapSlot({
        generationId: result.id,
        outfitId: before.id,
        slot: from.category === "accessory" ? "accessories" : from.category,
        toBlockId: to.id,
        fromBlockId: from.id,
      });
      if (!response.ok) {
        toast(response.error);
        return;
      }
      // The swapped fit has a new id, so it starts unsaved and unworn.
      setResult((r) => r && { ...r, outfits: r.outfits.map((o) => (o.id === before.id ? response.outfit : o)) });
      setSwapping(null);
    });
  }

  function dislike(outfit: Outfit, reason: string) {
    act(async () => {
      await recordOutfitEvent({
        type: "disliked",
        outfit,
        reason,
        styleId: result?.request.styleId,
        occasion: result?.request.occasion,
        generationId: result?.id,
      });
      patch(outfit.id, { disliked: true });
      setSheet(null);
      toast("Got it. The next set will be different.");
    });
  }

  const WeatherIcon = CONDITION_ICON[weather.condition];
  const styleName = styles.find((s) => s.id === styleId)?.name;
  const waiting = !error && (pending || !current);

  return (
    <>
      <ChipRow className="pb-3 pt-1">
        <Chip
          onClick={() => {
            setDraft(draftFrom(weather));
            setSheet("weather");
          }}
          leading={<WeatherIcon size={17} strokeWidth={2} aria-hidden />}
          aria-label={`Weather: ${Math.round(weather.tempC)} degrees, ${WEATHER_CONDITION_LABELS[weather.condition]}. Change`}
        >
          {knownWeather ? `${Math.round(weather.tempC)}°` : `${Math.round(weather.tempC)}°, a guess`}
        </Chip>
        <Chip onClick={() => setSheet("tune")} leading={<SlidersHorizontal size={16} strokeWidth={2} aria-hidden />}>
          {[getOccasion(occasion)?.label, styleName, steer.trim()].filter(Boolean).join(", ")}
        </Chip>
      </ChipRow>

      {pinnedBlock ? (
        <div className="pb-4">
          <PinnedRow
            block={pinnedBlock}
            onRemove={() => {
              router.replace("/today");
            }}
          />
        </div>
      ) : null}

      {error ? (
        <div className="px-4">
          <InsetGroup>
            <div className="px-4 py-3 text-callout text-label-2">{error.message}</div>
            {error.code === "invalid" ? null : <Row title="Add pieces" href="/closet/add" />}
          </InsetGroup>
        </div>
      ) : waiting ? (
        <div className="px-4" aria-live="polite">
          <span className="sr-only">Styling…</span>
          <Skeleton className="aspect-[4/5] w-[calc(100%-28px)] rounded-3xl" />
        </div>
      ) : (
        <OutfitCarousel
          key={result?.id}
          index={index}
          onIndexChange={setIndex}
          items={outfits.map((outfit, i) => ({
            id: outfit.id,
            content: (
              <TodayOutfitCard
                outfit={outfit}
                blocks={blocks}
                score={scoreOf(outfit)}
                state={cards[outfit.id] ?? EMPTY_CARD_STATE}
                pending={acting}
                enter={revealed && i === 0}
                onSave={() => save(outfit)}
                onShare={() => setSheet("share")}
                onNope={() => setSheet("nope")}
                onSwapPiece={setSwapping}
                onShowScore={() => setSheet("score")}
              />
            ),
          }))}
        />
      )}

      <div className="mt-8 px-4">
        <WeekBanner data={week} className="mb-6" />
        <InsetGroup>
          <Row
            leading={
              <RowIcon>
                <ImageIcon aria-hidden />
              </RowIcon>
            }
            title="Copy a look from a picture"
            href="/inspo/new"
          />
          <Row
            leading={
              <RowIcon>
                <Luggage aria-hidden />
              </RowIcon>
            }
            title="Plan a trip"
            href="/trips/new"
          />
        </InsetGroup>
        {tasteEvents >= 3 ? (
          <p className="mt-3 text-center text-footnote text-label-2">
            <Link href="/you/taste" className="inline-block py-2 text-tint">
              Shaped by {tasteEvents} of your choices
            </Link>
          </p>
        ) : null}
      </div>

      <BottomBar>
        <Button variant="secondary" className="flex-1 px-3 text-label" onClick={() => generate({ asked: Boolean(steer.trim()) })} disabled={pending}>
          <Shuffle size={19} strokeWidth={2.2} className={pending ? "animate-pulse motion-reduce:animate-none" : undefined} aria-hidden />
          {pending ? "Styling…" : "New fits"}
        </Button>
        {state.worn ? (
          <Button className="flex-1" onClick={() => setSheet("share")}>
            <Send size={18} strokeWidth={2.2} aria-hidden />
            Share it
          </Button>
        ) : (
          <Button className="flex-1 px-3" onClick={() => current && wear(current)} disabled={!current || acting || pending}>
            <Check size={20} strokeWidth={2.4} aria-hidden />
            Wear this
          </Button>
        )}
      </BottomBar>

      <WeatherSheet
        open={sheet === "weather"}
        onOpenChange={toggle("weather")}
        draft={draft}
        onDraftChange={setDraft}
        locating={locating}
        onLocate={async () => {
          setLocating(true);
          const forecast = await fetchForecast();
          setLocating(false);
          if (!forecast) return void toast("Could not get your location. Set it by hand.");
          setSheet(null);
          generate({ weather: forecast });
        }}
        onDone={(next) => {
          setCachedWeather(next);
          generate({ weather: next });
        }}
      />

      <TuneSheet
        open={sheet === "tune"}
        onOpenChange={toggle("tune")}
        styles={styles}
        styleId={styleId}
        onStyleChange={(next) => choose({ styleId: next, occasion })}
        occasion={occasion}
        onOccasionChange={(next) => choose({ styleId, occasion: next })}
        steer={steer}
        onSteerChange={setSteer}
        onApply={() => {
          setSheet(null);
          generate({ asked: true });
        }}
      />

      {reward ? (
        <WornMoment
          open={rewardOpen}
          onOpenChange={(open) => {
            setRewardOpen(open);
            if (!open) router.refresh();
          }}
          pieces={blocksForSlots(reward.outfit.slots, byId)}
          streak={reward.streak}
          onUndo={takeBack}
        />
      ) : null}

      {current ? (
        <>
          <SwapSheet
            current={swapping}
            slots={current.slots}
            blocks={blocks}
            occasion={context.occasion}
            weather={context.weather}
            pending={acting}
            onPick={(block) => swapping && swap(swapping, block)}
            onClose={() => setSwapping(null)}
          />

          <Sheet open={sheet === "score"} onOpenChange={toggle("score")} title={`${scoreOf(current).total}. ${scoreOf(current).verdict}.`}>
            <ScoreBreakdown score={scoreOf(current)} className="pb-4 pt-2" />
          </Sheet>

          <Sheet open={sheet === "nope"} onOpenChange={toggle("nope")} title="What's off?" description="The next set will avoid it.">
            <div className="flex flex-wrap gap-2 pb-4 pt-1">
              {DISLIKE_REASONS.map((reason) => (
                <Chip key={reason.id} disabled={acting} onClick={() => dislike(current, reason.id)}>
                  {reason.label}
                </Chip>
              ))}
            </div>
          </Sheet>

          <ShareFitSheet
            open={sheet === "share"}
            onOpenChange={toggle("share")}
            name={current.name}
            slots={current.slots}
            blocks={blocks}
            context={context}
          />
        </>
      ) : null}
    </>
  );
}
