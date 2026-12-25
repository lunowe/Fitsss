"use client";

import { useState } from "react";

import type { Shape } from "@/components/outfit/layout-core";
import { paperHex, type Block, type OutfitSlots } from "@/domain";

import { DemoFit } from "./DemoFit";
import { Justified } from "./Justified";

/**
 * What a shared link looks like to the friend who opens it. The visitor votes
 * on a demo fit and sees what the sender would see; the other votes are made
 * up and the caption says so.
 */
export function AskFriends({ closet, shapes, slots }: { closet: Block[]; shapes: Record<string, Shape>; slots: OutfitSlots }) {
  const [vote, setVote] = useState<"wear" | "change" | null>(null);
  const wear = 5 + (vote === "wear" ? 1 : 0);
  const change = 2 + (vote === "change" ? 1 : 0);

  return (
    <section className="text-white" style={{ backgroundColor: paperHex("cobalt") }}>
      <div className="mx-auto grid max-w-[1240px] items-center gap-x-20 gap-y-10 px-5 py-20 md:grid-cols-2 md:px-10 md:py-32">
        <div className="order-1 md:order-2">
          <Justified size={18.77} lines={[["Can’t decide?", 66], ["Send it", 134]]} />
          <p className="mt-5 max-w-[36ch] text-[18px] leading-[1.45]">
            Share a fit as a link or a story card. Friends vote with one tap, no app and no account, and you get an answer before you have to leave.
          </p>
        </div>

        <div className="order-2 mx-auto w-full max-w-[440px] md:order-1">
          <div className="overflow-hidden rounded-[36px] text-black" style={{ backgroundColor: paperHex("butter") }}>
            <DemoFit closet={closet} shapes={shapes} slots={slots} className="mx-auto w-[86%] pt-2" />
            <div className="p-4 pt-2">
              <p className="text-display wear-relaxed px-1 pb-4 text-[23px]">Would you wear it?</p>
              <div className="flex gap-2.5">
                {(["wear", "change"] as const).map((option) => {
                  const count = option === "wear" ? wear : change;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={vote === option}
                      onClick={() => setVote(option)}
                      style={{ flexGrow: vote ? count : 1, flexBasis: 0 }}
                      className={`h-[72px] min-w-[138px] whitespace-nowrap rounded-full px-4 text-[17px] font-bold transition-[flex-grow,transform] duration-500 ease-[var(--ease-land)] active:scale-[0.97] ${
                        option === "wear" ? "bg-black text-white" : "bg-white text-black"
                      }`}
                    >
                      {option === "wear" ? "Wear it" : "Change it"}
                      {vote ? <span className="ml-2 tabular-nums">{count}</span> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <p className="mt-3 text-center text-subhead">{vote ? "You voted. The other seven are made up." : "Go on, vote."}</p>
        </div>
      </div>
    </section>
  );
}
