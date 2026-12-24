import Link from "next/link";

import { countFits, paperHex } from "@/domain";

import { AskFriends } from "./AskFriends";
import { DEMO_ASPECTS, DEMO_CLOSET, DEMO_SPRITE, demoMonth } from "./demo";
import { demoTurn } from "./demo-turn";
import { DemoFit } from "./DemoFit";
import { Justified } from "./Justified";
import { Multiplier } from "./Multiplier";
import { Playground } from "./Playground";

const DAYS = 35;

/**
 * The public page. Each section is its own roll of paper, edge to edge, and
 * each one is a thing to try rather than a claim to read.
 */
export function Landing() {
  const month = demoMonth(DAYS);
  return (
    <main className="overflow-x-clip">
      {/* Zero-size rather than hidden: display:none would also disable the patterns inside. */}
      <svg width="0" height="0" className="absolute" aria-hidden dangerouslySetInnerHTML={{ __html: DEMO_SPRITE }} />

      <Playground closet={DEMO_CLOSET} aspects={DEMO_ASPECTS} first={demoTurn(DEMO_CLOSET, 0)} />
      <Multiplier closet={DEMO_CLOSET} aspects={DEMO_ASPECTS} />
      <AskFriends closet={DEMO_CLOSET} aspects={DEMO_ASPECTS} slots={demoTurn(DEMO_CLOSET, 5).slots} />

      <section className="bg-black text-white">
        <div className="mx-auto grid max-w-[1240px] items-end gap-x-20 gap-y-5 px-5 pb-10 pt-20 md:grid-cols-2 md:px-10 md:pb-14 md:pt-32">
          <Justified size={14.28} lines={[["A month of", 112.2], ["getting dressed", 71]]} />
          <p className="max-w-[38ch] text-[18px] leading-[1.45] text-white/80">
            Tap “Wear this” in the morning and the day takes its colors. By the end of the month you can see what you really wear, and what has been hiding at the back.
          </p>
        </div>
        <div className="grid grid-cols-7">
          {month.map(({ slots, paper }, i) => (
            <div key={i} className="px-[8%] py-[6%]" style={{ backgroundColor: paper }}>
              <DemoFit closet={DEMO_CLOSET} aspects={DEMO_ASPECTS} slots={slots} />
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white text-black">
        <div className="mx-auto grid max-w-[1240px] gap-x-20 gap-y-10 px-5 py-20 md:grid-cols-2 md:px-10 md:py-32">
          <Justified size={19.06} lines={[["No photos", 88.7], ["No forms", 95.5], ["No excuses", 75.2]]} />
          <dl className="space-y-7 text-[18px] leading-[1.45]">
            {FACTS.map(([term, text]) => (
              <div key={term}>
                <dt className="text-[20px] font-bold">{term}</dt>
                <dd className="mt-1 max-w-[46ch] text-black/75">{text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="text-black" style={{ backgroundColor: paperHex("bubblegum") }}>
        <div className="mx-auto max-w-[1240px] px-5 pb-[calc(env(safe-area-inset-bottom)+28px)] pt-20 md:px-10 md:pt-32">
          <p className="max-w-[24ch] text-[24px] font-bold leading-[1.2] md:text-[34px]">
            This demo closet has {DEMO_CLOSET.length} pieces and makes {countFits(DEMO_CLOSET).toLocaleString("en-US")} outfits. What does yours make?
          </p>
          <Link
            href="/register"
            className="mt-7 flex h-16 w-full items-center justify-center rounded-full bg-black px-9 text-[19px] font-bold text-white transition-transform duration-150 ease-out active:scale-[0.96] md:w-fit"
          >
            Fill my closet
          </Link>
          {/* The wordmark at full measure: slim, regular, oversized. */}
          <div className="mt-20 [container-type:inline-size] md:mt-28" role="img" aria-label="Fitsss">
            <p aria-hidden className="text-display whitespace-nowrap" style={{ fontSize: "27.2cqw", lineHeight: 0.78 }}>
              Fit<span className="wear-slim">s</span>s<span className="wear-oversized">s</span>
            </p>
          </div>
          <footer className="mt-10 flex items-center justify-between text-subhead font-semibold">
            <span>Shuffle your closet.</span>
            <Link href="/login" className="flex min-h-11 items-center">
              Sign in
            </Link>
          </footer>
        </div>
      </section>
    </main>
  );
}

const FACTS = [
  ["You tap, it draws", "Pick the piece, the color and the fit. Your closet appears as clean flat drawings, so there is nothing to photograph, crop or tidy up first."],
  ["It checks the weather", "Too warm and too cold stay in the closet. Shorts will never be suggested in the snow."],
  ["It learns what you like", "Save a fit, swap a piece or say nope. The next set takes the hint."],
  ["Every fit gets a score", "Color, dress code, proportions and weather, from 0 to 100, with a plain sentence for each."],
] as const;
