import "server-only";

import { ImageResponse } from "next/og";
import type { CSSProperties, ReactElement } from "react";

import { backdropOf } from "@/components/outfit/FitSheet";
import { layoutFit } from "@/components/outfit/layout";
import { garmentArt, garmentSvg } from "@/components/silhouettes/render";
import { getBackdrop, verdictFor, type SharedFit, type SharedPiece } from "@/domain";

import { STORY, fitInto, planStory, type SheetPlacement } from "./compose";
import { TEXT_FONT, displayFont, fontsFor } from "./fonts";
import { SITE_HOST } from "./site";
import { SHOWCASE } from "./showcase";
import { LEADING, inset, scoreStretch, setType, titleOf, type SetText } from "./type";

/**
 * The share pictures. They are drawn by next/og, which knows neither CSS
 * variables nor variable fonts, so garments come in as finished SVGs and type
 * in static cuts. Composition comes from the same code the app uses.
 */

type CardFit = Pick<SharedFit, "name" | "pieces" | "backdrop" | "score" | "byline">;

export function Garments({
  pieces,
  at,
  line,
}: {
  pieces: readonly SharedPiece[];
  at: SheetPlacement;
  /** Outline weight in pixels. */
  line: number;
}) {
  return (
    <>
      {layoutFit(pieces).map(({ piece, key, rotate, ...box }, i) => {
        const [x, y, w, h] = [at.x + box.x * at.scale, at.y + box.y * at.scale, box.w * at.scale, box.h * at.scale];
        const art = garmentArt(piece.typeId, piece.variant, piece.fit);
        const unit = w / (art.width * art.scale[0]);
        const svg = garmentSvg(
          { ...piece, color: piece.color.hex, secondaryColor: piece.secondaryColor?.hex },
          {
            id: `g${i}`,
            strokeWidth: Math.round((line / unit) * 1000) / 1000,
            attrs: `width="${Math.round(w)}" height="${Math.round(h)}"`,
          },
        );
        return (
          // eslint-disable-next-line @next/next/no-img-element -- not a page: next/og draws it
          <img
            key={key}
            alt=""
            src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`}
            width={Math.round(w)}
            height={Math.round(h)}
            style={{ position: "absolute", left: x, top: y, width: w, height: h, transform: `rotate(${rotate}deg)` }}
          />
        );
      })}
    </>
  );
}

export function SetLines({ set, x, y, color }: { set: SetText; x: number; y: number; color: string }) {
  return (
    <div style={{ position: "absolute", left: x, top: y, display: "flex", flexDirection: "column", color }}>
      {set.lines.map((line, i) => (
        <div
          key={i}
          style={{
            display: "flex",
            whiteSpace: "pre",
            height: set.size * line.lead,
            lineHeight: LEADING,
            fontSize: set.size,
            fontFamily: displayFont(line.stretch),
            fontWeight: 900,
            letterSpacing: set.size * line.spacing,
            marginLeft: set.size * line.hang,
          }}
        >
          {line.text}
        </div>
      ))}
    </div>
  );
}

export const WORDMARK_STRETCH = [60, 100, 150] as const;

/** Wordmark.tsx, for pictures. */
export function CardWordmark({ size, style }: { size: number; style?: CSSProperties }) {
  const part = (text: string, stretch: number, spacing: number) => (
    <span style={{ fontFamily: displayFont(stretch), fontWeight: 900, letterSpacing: size * spacing }}>{text}</span>
  );
  return (
    <div style={{ display: "flex", fontSize: size, lineHeight: 0.92, ...style }}>
      {part("Fit", 100, -0.02)}
      {part("s", 60, 0)}
      {part("s", 100, -0.02)}
      {part("s", 150, -0.02)}
    </div>
  );
}

const paperOf = (fit: CardFit) => getBackdrop(fit.backdrop) ?? backdropOf(fit.pieces);

/** Revoked links should stop working soon, so nothing is cached for long. */
const CACHE = "public, max-age=300, s-maxage=300";

export async function renderCard(
  element: ReactElement,
  options: { width: number; height: number; stretches: Iterable<number>; headers?: Record<string, string> },
): Promise<ImageResponse> {
  return new ImageResponse(element, {
    width: options.width,
    height: options.height,
    fonts: await fontsFor([...options.stretches, ...WORDMARK_STRETCH]),
    headers: { "Cache-Control": CACHE, ...options.headers },
  });
}

/** 1080 × 1920, for Stories and TikTok. StoryCard.tsx is its twin in the DOM. */
export async function storyCard(fit: CardFit, headers?: Record<string, string>): Promise<ImageResponse> {
  const paper = paperOf(fit);
  const plan = planStory(fit.name, fit.pieces);
  const { width, height, margin } = STORY;
  return renderCard(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: paper.hex,
        color: paper.ink,
        fontFamily: TEXT_FONT,
      }}
    >
      <SetLines set={plan.title} x={margin} y={plan.titleY} color={paper.ink} />
      {/* 1px in the app at phone width, the same weight here. */}
      <Garments pieces={fit.pieces} at={plan.sheet} line={width / 390} />
      <div
        style={{
          position: "absolute",
          left: margin,
          right: margin,
          bottom: 96,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 40, lineHeight: 1.2, marginBottom: 22 }}>{verdictFor(fit.score)}</div>
          <div
            style={{
              fontFamily: displayFont(scoreStretch(fit.score)),
              fontWeight: 900,
              fontSize: 216,
              lineHeight: 0.68,
              letterSpacing: -6,
              marginLeft: -216 * inset(String(fit.score), scoreStretch(fit.score)),
            }}
          >
            {String(fit.score)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ fontSize: 40, lineHeight: 1.2 }}>Would you wear it?</div>
          <CardWordmark size={92} style={{ marginTop: 26 }} />
          <div style={{ fontSize: 32, lineHeight: 1, marginTop: 10 }}>{SITE_HOST}</div>
        </div>
      </div>
    </div>,
    { width, height, stretches: [...plan.title.lines.map((l) => l.stretch), scoreStretch(fit.score)], headers },
  );
}

export const OG = { width: 1200, height: 630 } as const;

/** 1200 × 630, for link previews. */
export async function linkCard(fit: CardFit): Promise<ImageResponse> {
  const paper = paperOf(fit);
  const title = setType(titleOf(fit.name), { width: 600, height: 330, maxLines: 3 });
  return renderCard(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        backgroundColor: paper.hex,
        color: paper.ink,
        fontFamily: TEXT_FONT,
      }}
    >
      <Garments pieces={fit.pieces} at={fitInto(fit.pieces, { x: 700, y: 24, w: 460, h: 582 })} line={1.6} />
      <SetLines set={title} x={56} y={52} color={paper.ink} />
      <div style={{ position: "absolute", left: 56, bottom: 52, display: "flex", alignItems: "flex-end" }}>
        <div
          style={{
            flexShrink: 0,
            fontFamily: displayFont(scoreStretch(fit.score)),
            fontWeight: 900,
            fontSize: 156,
            lineHeight: 0.68,
            letterSpacing: -4,
            marginLeft: -156 * inset(String(fit.score), scoreStretch(fit.score)),
          }}
        >
          {String(fit.score)}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, marginLeft: 32 }}>
          <div style={{ fontSize: 32, lineHeight: 1, whiteSpace: "nowrap" }}>Would you wear it?</div>
          <CardWordmark size={64} style={{ marginTop: 14, lineHeight: 0.7 }} />
        </div>
      </div>
    </div>,
    { ...OG, stretches: [...title.lines.map((l) => l.stretch), scoreStretch(fit.score)] },
  );
}

/** The site's own link picture: a rail of fits standing on the name. */
export async function siteCard(): Promise<ImageResponse> {
  const rail = 372;
  const w = OG.width / SHOWCASE.length;
  return renderCard(
    <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundColor: "#ffffff" }}>
      {SHOWCASE.map(({ backdrop, pieces }, i) => (
        <div
          key={backdrop}
          style={{
            position: "absolute",
            left: i * w,
            top: 0,
            width: w,
            height: rail,
            display: "flex",
            overflow: "hidden",
            backgroundColor: getBackdrop(backdrop)!.hex,
          }}
        >
          <Garments pieces={pieces} at={fitInto(pieces, { x: 14, y: 18, w: w - 28, h: rail - 36 })} line={1.3} />
        </div>
      ))}
      <CardWordmark size={317} style={{ position: "absolute", left: 24, top: rail - 8, color: "#000000" }} />
    </div>,
    { ...OG, stretches: [] },
  );
}
