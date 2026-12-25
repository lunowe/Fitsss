"use client";

import Link from "next/link";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { FitSheet, ScoreBadge } from "@/components/outfit";
import { SetType } from "@/components/share/SetType";
import { BackButton, BottomBar, InsetGroup, Row, Screen } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { blocksForSlots, getBackdrop, type Block, type SharedFit } from "@/domain";
import { setType } from "@/lib/share/type";
import { missingFor, type Idea } from "@/lib/week/ideas";
import { cn } from "@/lib/utils";
import { enterWeek } from "@/server/week";
import type { EnterPage } from "@/server/week-queries";

import { Cutout } from "./Cutout";
import { shareEntry } from "./share";

/** Ideas shown at a time. Two rows of three. */
const ROWS = 6;
/** The paper stays in view while the thumbs scroll, and leaves them room on a short phone. */
const STAGE_HEIGHT = "clamp(240px, 100dvh - 390px, 520px)";

/**
 * Picking the fit to enter. The best one is already on the paper, so entering
 * takes a single tap; everything below it is there to change your mind.
 */
export function EnterScreen({ page }: { page: EnterPage }) {
  const { theme, blocks, ideas, mine } = page;
  const paper = getBackdrop(theme.backdrop)!;
  const looks = page.looks.filter((look) => look.fits);
  const others = page.looks.filter((look) => !look.fits);
  const options = [...looks, ...ideas];

  const [chosen, setChosen] = useState<Idea | null>(() => options.reduce<Idea | null>((best, o) => (best && best.score >= o.score ? best : o), null));
  const [shown, setShown] = useState(ROWS);
  const [showName, setShowName] = useState(page.firstName !== null);
  const [entered, setEntered] = useState<SharedFit | null>(null);
  const [pending, startTransition] = useTransition();
  const byId = useMemo(() => new Map(blocks.map((b) => [b.id, b])), [blocks]);

  function submit() {
    if (!chosen) return;
    startTransition(async () => {
      try {
        const result = await enterWeek({ week: page.week, slots: chosen.slots, showName });
        if (!result.ok) {
          toast(result.errors[0] ?? "That one did not go in");
          return;
        }
        navigator.vibrate?.([14, 60, 24]);
        window.scrollTo({ top: 0 });
        setEntered(result.fit);
      } catch {
        toast("No connection. Your fit is not in yet.");
      }
    });
  }

  if (entered) return <Entered fit={entered} theme={theme} rivals={page.rivals} />;

  const strip = (title: string) => (
    <div className="flex h-11 shrink-0 items-center justify-between">
      <BackButton href="/week" className="text-current [&>span]:sr-only" />
      <h1 className="text-headline">{title}</h1>
      <p className="min-w-11 text-right text-subhead font-semibold">{page.left}</p>
    </div>
  );
  const stage = "mx-auto flex w-full max-w-[480px] flex-col px-4 pt-[env(safe-area-inset-top)]";
  const solid = { backgroundColor: paper.ink, color: paper.ink === "#000000" ? "#ffffff" : "#000000" };

  if (mine?.locked) {
    return (
      <Full paper={paper}>
        {strip(theme.title)}
        <Cutout pieces={mine.fit.pieces} backdrop={paper.id} className="my-4" />
        <h2 className="text-center text-title-2">Your fit is out there.</h2>
        <p className="mx-auto mb-4 mt-0.5 max-w-[34ch] text-balance text-center text-subhead">
          People have already seen it, so it stays as it is until the week ends.
        </p>
        <Button asChild className="w-full" style={solid}>
          <Link href="/week#standings">See how it is doing</Link>
        </Button>
      </Full>
    );
  }

  if (page.out) {
    return (
      <Full paper={paper}>
        {strip(theme.title)}
        <div className="flex flex-1 flex-col justify-center pb-6">
          <div className="@container">
            <SetType as="h2" set={setType("Back on Monday", { width: 100, height: 90, maxLines: 3 })} per={100} label="Back on Monday" />
          </div>
          <p className="mt-6 max-w-[32ch] text-body">You withdrew a fit people had already seen, so this week is done for you. A new theme starts Monday.</p>
        </div>
        <Button asChild className="w-full" style={solid}>
          <Link href="/week">Judge the others</Link>
        </Button>
      </Full>
    );
  }

  if (!chosen) {
    const headline = "Not in your closet yet";
    return (
      <Full paper={paper}>
        {strip(theme.title)}
        <div className="flex flex-1 flex-col justify-center pb-6">
          <div className="@container">
            <SetType as="h2" set={setType(headline, { width: 100, height: 90, maxLines: 3 })} per={100} label={headline} />
          </div>
          <p className="mt-6 max-w-[32ch] text-body">{missingFor(theme)}</p>
          <p className="mt-2 max-w-[32ch] text-body">You can still judge everyone else.</p>
        </div>
        <Button asChild className="w-full" style={solid}>
          <Link href="/closet/add">Add pieces</Link>
        </Button>
      </Full>
    );
  }

  return (
    <Screen hasBottomBar>
      <section className="sticky top-0 z-20" style={{ backgroundColor: paper.hex, color: paper.ink }}>
        <div className={cn(stage, "pb-3")} style={{ height: STAGE_HEIGHT }}>
          {strip(theme.title)}
          <Cutout key={chosen.key} pieces={blocksForSlots(chosen.slots, byId)} backdrop={paper.id} enter className="mb-2 mt-1" />
          <div className="flex shrink-0 items-end justify-between gap-4">
            <p className="min-w-0 text-balance text-headline">{chosen.name}</p>
            <ScoreBadge score={chosen.score} className="shrink-0 text-[44px] leading-[0.8]" />
          </div>
        </div>
      </section>

      <div className="px-4 pt-5">
        <p className="text-callout text-label-2">{theme.brief} These answer it.</p>

        {looks.length ? (
          <Group title="Your looks">
            <Grid options={looks} chosen={chosen.key} onPick={setChosen} byId={byId} />
          </Group>
        ) : null}

        {ideas.length ? (
          <Group title="From your closet">
            <Grid options={ideas.slice(0, shown)} chosen={chosen.key} onPick={setChosen} byId={byId} />
            {shown < ideas.length ? (
              <Button variant="secondary" className="mt-4 w-full text-label" onClick={() => setShown((n) => n + ROWS)}>
                <Plus size={19} strokeWidth={2.2} aria-hidden />
                More ideas
              </Button>
            ) : null}
          </Group>
        ) : null}

        {page.firstName ? (
          <InsetGroup className="mt-7">
            <Row
              title="Show my first name"
              subtitle={showName ? `The board says “${page.firstName}”` : "The board shows no name"}
              trailing={<Switch checked={showName} onCheckedChange={setShowName} aria-label="Show my first name" />}
            />
          </InsetGroup>
        ) : null}
        <p className="mt-2 px-4 text-footnote text-label-2">Your fit gets a public page. The rest of your closet stays private.</p>

        {others.length ? (
          <Group title="Not this week" note={`${others.length === 1 ? "This look misses" : "These looks miss"} the brief: ${theme.brief.charAt(0).toLowerCase()}${theme.brief.slice(1)}`}>
            <ul className="grid grid-cols-3 gap-2.5">
              {others.slice(0, 9).map((look) => (
                <li key={look.key} className="opacity-45">
                  <FitSheet pieces={blocksForSlots(look.slots, byId)} className="rounded-[16px]" />
                </li>
              ))}
            </ul>
          </Group>
        ) : null}
      </div>

      <BottomBar>
        <Button className="flex-1" onClick={submit} disabled={pending}>
          {pending ? "Entering…" : mine ? "Swap to this fit" : "Enter this fit"}
        </Button>
      </BottomBar>
    </Screen>
  );
}

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h2 className="text-title-2">{title}</h2>
      {note ? <p className="mt-1 text-subhead text-label-2">{note}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Grid({ options, chosen, onPick, byId }: { options: Idea[]; chosen: string; onPick: (idea: Idea) => void; byId: Map<string, Block> }) {
  return (
    <ul className="grid grid-cols-3 gap-2.5">
      {options.map((option) => {
        const on = option.key === chosen;
        return (
          <li key={option.key}>
            <button
              type="button"
              aria-pressed={on}
              aria-label={`${option.name}, scores ${option.score}`}
              onClick={() => {
                navigator.vibrate?.(8);
                onPick(option);
              }}
              // Tabbing through them must not park one behind the paper.
              style={{ scrollMarginTop: `calc(${STAGE_HEIGHT} + 16px)` }}
              className={cn(
                "block w-full scroll-mb-40 rounded-[16px] transition-transform duration-150 ease-out active:scale-95",
                on && "ring-[3px] ring-ink ring-offset-2 ring-offset-bg",
              )}
            >
              <FitSheet pieces={blocksForSlots(option.slots, byId)} className="rounded-[16px]" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type Paper = NonNullable<ReturnType<typeof getBackdrop>>;

/** A screen that is nothing but paper, down to the tab bar. */
function Full({ paper, children }: { paper: Paper; children: ReactNode }) {
  return (
    <div style={{ backgroundColor: paper.hex, color: paper.ink }}>
      <div className="mx-auto flex h-[calc(100dvh-var(--tabbar-h)-env(safe-area-inset-bottom))] min-h-[440px] w-full max-w-[480px] flex-col px-4 pb-4 pt-[env(safe-area-inset-top)]">{children}</div>
    </div>
  );
}

/** The moment it goes in, and the best moment to send it to somebody. */
function Entered({ fit, theme, rivals }: { fit: SharedFit; theme: EnterPage["theme"]; rivals: number }) {
  const paper = getBackdrop(theme.backdrop)!;
  return (
    <Full paper={paper}>
      <div className="@container shrink-0 pt-6" role="status">
        <SetType as="h1" set={setType("You're in", { width: 100, height: 44, maxLines: 1 })} per={100} label="You're in" />
      </div>
      <Cutout pieces={fit.pieces} backdrop={paper.id} enter className="my-5" />
      <p className="mb-3 text-center text-subhead">{theme.title}. Now let people argue about it.</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={() => void shareEntry(fit, `My fit for ${theme.title.toLowerCase()}. Would you wear it?`)}
          className="flex h-[50px] flex-1 items-center justify-center rounded-full border-2 border-current text-headline transition-transform duration-150 ease-out active:scale-[0.98]"
        >
          Share it
        </button>
        <Link
          href="/week"
          className="flex h-[50px] flex-1 items-center justify-center rounded-full text-headline transition-transform duration-150 ease-out active:scale-[0.98]"
          style={{ backgroundColor: paper.ink, color: paper.ink === "#000000" ? "#ffffff" : "#000000" }}
        >
          {rivals > 1 ? "Judge the others" : "Done"}
        </Link>
      </div>
    </Full>
  );
}
