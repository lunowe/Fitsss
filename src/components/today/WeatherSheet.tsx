"use client";

import { useEffect, useRef } from "react";
import {
  Cloud,
  CloudLightning,
  CloudRain,
  Minus,
  LocateFixed,
  Plus,
  Snowflake,
  Sun,
  Wind,
  type LucideIcon,
} from "lucide-react";

import { Chip, ChipRow, Sheet } from "@/components/shell";
import { Button } from "@/components/ui/button";
import {
  WEATHER_CONDITIONS,
  WEATHER_CONDITION_LABELS,
  type WeatherCondition,
  type WeatherSnapshot,
} from "@/domain";

export const CONDITION_ICON: Record<WeatherCondition, LucideIcon> = {
  clear: Sun,
  cloudy: Cloud,
  rain: CloudRain,
  snow: Snowflake,
  wind: Wind,
  storm: CloudLightning,
};

const MIN_TEMP = -30;
const MAX_TEMP = 45;

function clampTemp(value: number): number {
  return Math.min(MAX_TEMP, Math.max(MIN_TEMP, Math.round(value)));
}

/**
 * A press-and-hold stepper button: one step on tap, then repeats while held.
 * Long-press is what makes setting 8° from 21° bearable on a phone.
 */
function StepButton({
  label,
  icon: Icon,
  onStep,
}: {
  label: string;
  icon: LucideIcon;
  onStep: () => void;
}) {
  const timers = useRef<{ delay?: ReturnType<typeof setTimeout>; repeat?: ReturnType<typeof setInterval> }>({});

  const stop = () => {
    if (timers.current.delay) clearTimeout(timers.current.delay);
    if (timers.current.repeat) clearInterval(timers.current.repeat);
    timers.current = {};
  };

  useEffect(() => stop, []);

  return (
    <button
      type="button"
      aria-label={label}
      className="flex size-11 shrink-0 items-center justify-center rounded-full bg-fill text-label transition-[background-color,transform] duration-150 ease-out active:scale-95 active:bg-fill-2"
      // Keyboard and assistive tech send a click with no pointer behind it.
      onClick={(event) => {
        if (event.detail === 0) onStep();
      }}
      onPointerDown={() => {
        onStep();
        timers.current.delay = setTimeout(() => {
          timers.current.repeat = setInterval(onStep, 100);
        }, 400);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
    >
      <Icon size={20} strokeWidth={2} aria-hidden />
    </button>
  );
}

export interface WeatherDraft {
  tempC: number;
  condition: WeatherCondition;
}

/** The draft the sheet opens with, taken from whatever is on screen now. */
export function draftFrom(weather: WeatherSnapshot | null): WeatherDraft {
  return {
    tempC: clampTemp(weather?.tempC ?? 16),
    condition: weather?.condition ?? "cloudy",
  };
}

/**
 * Set today's weather by hand: a big temperature and one condition. The draft
 * lives in the parent, so opening the sheet always starts from today's numbers.
 */
export function WeatherSheet({
  open,
  onOpenChange,
  draft,
  onDraftChange,
  onDone,
  onLocate,
  locating,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  draft: WeatherDraft;
  /** Takes an updater so a held-down stepper never works from a stale value. */
  onDraftChange: (update: (current: WeatherDraft) => WeatherDraft) => void;
  onDone: (weather: WeatherSnapshot) => void;
  /** Asks the device. The permission prompt only ever appears after this tap. */
  onLocate: () => void;
  locating: boolean;
}) {
  const { tempC, condition } = draft;
  const stepTemp = (delta: number) =>
    onDraftChange((current) => ({ ...current, tempC: clampTemp(current.tempC + delta) }));
  const setCondition = (next: WeatherCondition) =>
    onDraftChange((current) => ({ ...current, condition: next }));

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Weather"
      description="Anything too warm or too cold stays in the closet."
      footer={
        <Button
          className="w-full"
          onClick={() => {
            onDone({ tempC, condition, source: "manual" });
            onOpenChange(false);
          }}
        >
          Done
        </Button>
      }
    >
      <div className="flex items-center justify-center gap-7 py-4">
        <StepButton label="Colder" icon={Minus} onStep={() => stepTemp(-1)} />
        <div
          role="spinbutton"
          aria-label="Temperature in degrees Celsius"
          aria-valuenow={tempC}
          aria-valuemin={MIN_TEMP}
          aria-valuemax={MAX_TEMP}
          className="min-w-[3.5ch] text-center text-display text-[64px] tabular-nums text-label"
        >
          {tempC}°
        </div>
        <StepButton label="Warmer" icon={Plus} onStep={() => stepTemp(1)} />
      </div>

      <Button variant="secondary" className="mb-2 w-full" onClick={onLocate} disabled={locating}>
        <LocateFixed size={18} aria-hidden />
        {locating ? "Finding your forecast…" : "Use my location"}
      </Button>

      <ChipRow className="-mx-4 pb-1 pt-2">
        {WEATHER_CONDITIONS.map((id) => {
          const Icon = CONDITION_ICON[id];
          return (
            <Chip
              key={id}
              selected={condition === id}
              onClick={() => setCondition(id)}
              leading={<Icon size={15} strokeWidth={1.75} aria-hidden />}
            >
              {WEATHER_CONDITION_LABELS[id]}
            </Chip>
          );
        })}
      </ChipRow>
    </Sheet>
  );
}

