import type { CSSProperties } from "react";

import { SHEET, layoutFit, type DrawablePiece } from "@/components/outfit";
import { getBackdrop } from "@/domain";

/** Width of the crown on the 100 × 125 sheet. */
const WIDTH = 27;
const ASPECT = 64 / 46;

/** A crown resting on the collar of whatever this fit leads with. Drawn like the garments: flat, thin outline. */
export function Crown({ pieces, backdrop }: { pieces: readonly DrawablePiece[]; backdrop: string }) {
  const lead = layoutFit(pieces).find((p) => p.z === 30);
  if (!lead) return null;
  const gold = getBackdrop(backdrop === "butter" ? "tangerine" : "butter")!.hex;
  const height = WIDTH / ASPECT;
  const style = {
    left: `${((lead.x + lead.w / 2 - WIDTH / 2) / SHEET.width) * 100}%`,
    top: `${((lead.y - height * 0.84) / SHEET.height) * 100}%`,
    width: `${(WIDTH / SHEET.width) * 100}%`,
    zIndex: 60,
    rotate: "-6deg",
    "--i": 9,
  } as CSSProperties;
  return (
    <svg viewBox="0 0 64 46" className="fit-drop absolute block overflow-visible" style={style} fill={gold} stroke="#000" strokeWidth={1.6} strokeLinejoin="round" aria-hidden>
      <path d="M7 40 3 13l14.5 11L32 4l14.5 20L61 13l-4 27c-16 3.6-34 3.6-50 0Z" />
      <path d="M7.9 33.5c15.5 3.4 32.7 3.4 48.2 0" fill="none" />
      <circle cx="3" cy="11" r="2.8" />
      <circle cx="32" cy="3.5" r="3.2" />
      <circle cx="61" cy="11" r="2.8" />
    </svg>
  );
}
