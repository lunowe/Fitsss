import { getBackdrop, themeForWeek, weekKey } from "@/domain";

/** The week's paper is known before anything else is, so it is already there. */
export default function Loading() {
  const paper = getBackdrop(themeForWeek(weekKey(new Date())).backdrop)!;
  return <div className="min-h-[calc(100dvh-var(--tabbar-h)-env(safe-area-inset-bottom))]" style={{ backgroundColor: paper.hex }} aria-busy="true" aria-label="Loading fit of the week" />;
}
