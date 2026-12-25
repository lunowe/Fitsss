/* The films. Vertical 1080 × 1920. Text stays inside x 70..1010 and above
   y 1500, clear of TikTok's and Reels' own buttons and captions. */
"use strict";

/* ------------------------------------------------------------------ */
/* 1. Nothing to wear                                                  */
/* A question, buried under its own answer, then every outfit in it.   */
/* ------------------------------------------------------------------ */

FILMS["nothing-to-wear"] = (() => {
  // Beat at which each fit cuts in: beats, halves, quarters, eighths, stop.
  const cuts = [];
  for (let b = 9; b < 13; b += 1) cuts.push(b);
  for (let b = 13; b < 15; b += 0.5) cuts.push(b);
  for (let b = 15; b < 17; b += 0.25) cuts.push(b);
  for (let b = 17; b < 18; b += 0.125) cuts.push(b);
  // The full count holds for a second before the last fit lands.
  const STOP = 20;
  const END = 25;
  const PILE = Array.from({ length: 44 }, (_, i) => 1.5 + 5.4 * (i / 44) ** 0.72);

  return {
    beats: 30,
    groove: [[1, 8], [9, 18], [STOP + 1, 29.5]],
    cues: [
      [0, "slam"], [1, "slam", 0.8],
      ...PILE.filter((_, i) => i % 2 === 0).map((b) => [b + 0.5, "thud", 0.5]),
      [8, "whoosh"],
      ...cuts.map((b, i) => [b, "tick", i < 8 ? 1 : 0.7]),
      [17, "riser"], [18, "slam"], [STOP, "hit"], [END, "slam"], [END + 0.5, "tick"], [END + 1, "tick"],
    ],
    build(stage) {
      const rand = random(12);
      const ask = el(stage, "inset:0;background:#ff9ecb");
      const question = headline(ask, ["Nothing", "to wear?"], { y: 560, size: 262 });

      const ids = Object.keys(DATA.pieces).filter((id) => DATA.pieces[id].category !== "accessory");
      const pile = PILE.map((beat, i) => {
        const piece = DATA.pieces[ids[(i * 8) % ids.length]];
        const size = piece.category === "footwear" ? 340 : piece.category === "bottom" ? 720 : 590;
        const w = piece.aspect >= 1 ? size : size * piece.aspect;
        const h = w / piece.aspect;
        const x = lerp(-140, W - w + 140, rand());
        // Fills from the floor up, like laundry.
        const y = lerp(H - h * 0.72, 40, clamp(i / 40) ** 0.9) + (rand() - 0.5) * 220;
        const node = el(ask, `left:${x}px;top:${y}px;width:${w}px;height:${h}px`, paint(piece.svg));
        return { node, beat, tilt: (rand() - 0.5) * 95, y, h, side: rand() < 0.5 ? -1 : 1, lag: rand() };
      });

      const play = el(stage, "inset:0");
      const fits = cuts.map((_, i) => fit(play, DATA.fits[i % DATA.fits.length], { x: 120, y: 455, width: 840 }));
      const count = word(play, "0", { y: 118, size: 232 });
      const unit = label(play, "outfits. Same 24 pieces.", { y: 352, size: 50 });

      const last = el(stage, `inset:0;background:${DATA.hero.paper}`);
      const hero = fit(last, DATA.hero, { x: 120, y: 455, width: 840 });
      const score = word(last, String(DATA.hero.score), { y: 118, size: 300, color: DATA.hero.ink });
      const verdict = label(last, DATA.hero.verdict, { x: 560, y: 330, size: 60, color: DATA.hero.ink, align: "right", width: 450 });

      const end = signoff(stage);

      return (t) => {
        const b = t / BEAT;
        if (show(ask, b < 9)) {
          question.stretch((i) => land(span(t, i * BEAT, 0.5)));
          // Both lines are readable from the first frame: that is the hook.
          for (const p of pile) {
            const fall = span(t, p.beat * BEAT, 0.3);
            const settle = land(span(t, p.beat * BEAT + 0.3, 0.35));
            const away = inCubic(span(t, 8 * BEAT + p.lag * 0.12, 0.36));
            show(p.node, fall > 0);
            const drop = (1 - fall * fall) * -(p.y + p.h + 200);
            p.node.style.transform =
              `translate(${away * p.side * 1500}px, ${drop + away * -500}px) rotate(${p.tilt * (0.5 + 0.5 * fall) + away * p.side * 70}deg) scale(${1 + 0.05 * (fall >= 1 ? 1 - settle : 0)})`;
          }
        }
        if (show(play, b >= 9 && b < STOP)) {
          let now = 0;
          while (now + 1 < cuts.length && b >= cuts[now + 1]) now++;
          fits.forEach((f, i) => show(f.root, i === now));
          const data = DATA.fits[now % DATA.fits.length];
          const since = t - cuts[now] * BEAT;
          fits[now].drop(now < 4 ? since : now < 8 ? since * 1.6 : since + 0.3, { height: 200 });
          play.style.background = data.paper;
          play.style.color = data.ink;
          const n = Math.round(DATA.total ** (span(b, 9, 9) * 0.9 + 0.1 * inOut(span(b, 9, 9))));
          const shown = b >= 18 ? DATA.total : Math.max(1, n);
          count.text(shown.toLocaleString("en-US"));
          count.wear(56 + Math.log10(shown) * 27 + 6 * (1 - span(since, 0, 0.12)));
          count.node.style.color = unit.node.style.color = data.ink;
        }
        if (show(last, b >= STOP && b < END)) {
          const since = t - STOP * BEAT;
          hero.drop(since, { stagger: 0.06, length: 0.55, height: 700 });
          score.text(String(Math.round(DATA.hero.score * outCubic(span(since, 0.1, 0.55)))));
          score.wear(lerp(50, 138, land(span(since, 0.1, 0.8))));
          verdict.node.style.opacity = span(since, 0.75, 0.12);
        }
        if (show(end.root, b >= END)) end.at(t - END * BEAT);
      };
    },
  };
})();

/* ------------------------------------------------------------------ */
/* 2. Date at eight                                                    */
/* A story with a clock in it: shuffle, ask the group chat, leave.     */
/* ------------------------------------------------------------------ */

FILMS["date-at-eight"] = (() => {
  const TAKES = [7, 9.5, 12];
  const VOTES = [[17.5, 1], [18, 1], [18.25, 0], [18.75, 1], [19, 1], [19.25, 1], [19.75, 0], [20, 1], [20.25, 1], [20.5, 1], [20.75, 1]];
  return {
    beats: 32,
    groove: [[3, 14.5], [16.5, 22], [24, 31.5]],
    cues: [
      [0, "slam"], [0.5, "slam", 0.8], [3, "slam"], [3.5, "slam", 0.8], [6.5, "tap"],
      ...TAKES.flatMap((b, i) => [[b, i === 2 ? "hit" : "whoosh", i === 2 ? 1 : 0.7]]),
      [9.2, "tap"], [11.7, "tap"], [14.5, "slam"], [15, "slam", 0.8],
      ...VOTES.map(([b, yes]) => [b, yes ? "pop" : "thud", 0.9]),
      [22, "hit"], [24, "slam"], [24.5, "slam", 0.8], [27, "slam"], [27.5, "tick"], [28, "tick"],
    ],
    build(stage) {
      const card = (lines, paper, color, options = {}) => {
        const root = el(stage, `inset:0;background:${paper}`);
        return { root, head: headline(root, lines, { y: 600, color, ...options }) };
      };
      const one = card(["Date", "at eight"], "#ee3f2f", "#000");
      const two = card(["And it is", "7:46"], "#ffffff", "#000");

      const takes = DATA.takes.map((data) => {
        const root = el(stage, `inset:0;background:${data.paper}`);
        return {
          root,
          data,
          sheet: fit(root, data, { x: 130, y: 420, width: 800 }),
          score: word(root, "0", { y: 120, size: 270, color: data.ink }),
          verdict: label(root, data.verdict, { x: 530, y: 305, size: 58, color: data.ink, align: "right", width: 480 }),
        };
      });
      const button = el(stage, "left:70px;top:1470px;width:940px;height:150px;border-radius:75px;background:#000;color:#fff;font:700 58px/150px Inter,sans-serif;text-align:center", "Shuffle");

      const send = card(["Ask the", "group chat"], "#2b50f0", "#fff");

      const poll = el(stage, `inset:0;background:${DATA.takes[2].paper}`);
      const pollFit = fit(poll, DATA.takes[2], { x: 165, y: 90, width: 750 });
      const ask = word(poll, "Would you wear it?", { y: 1040, size: 98, color: DATA.takes[2].ink });
      ask.wear(stretchFor("Would you wear it?", 98, 935));
      const yes = el(poll, "top:1180px;height:210px;border-radius:105px;background:#000;color:#fff;font:700 54px/210px Inter,sans-serif;text-align:center;white-space:nowrap;overflow:hidden");
      const no = el(poll, "top:1180px;height:210px;border-radius:105px;background:#fff;color:#000;font:700 54px/210px Inter,sans-serif;text-align:center;white-space:nowrap;overflow:hidden");
      const settled = word(poll, "", { y: 1430, size: 110, color: DATA.takes[2].ink });

      const out = card(["Out the", "door 7:52"], "#ffdf5e", "#000");
      const end = signoff(stage, { paper: "#8fe3b4", line: "Your closet, shuffled." });

      return (t) => {
        const b = t / BEAT;
        const type = (scene, from, to) => {
          if (show(scene.root, b >= from && b < to)) {
            const since = t - from * BEAT;
            scene.head.stretch((i) => land(span(since, i * BEAT * 0.5, 0.5)));
            scene.head.rows.forEach(({ node }, i) => (node.style.opacity = since >= i * BEAT * 0.5 - 0.001 || from === 0 ? 1 : 0));
          }
        };
        type(one, 0, 3);
        type(two, 3, 6);

        takes.forEach((take, i) => {
          const from = i === 0 ? 6 : TAKES[i];
          const to = TAKES[i + 1] ?? 14.5;
          if (!show(take.root, b >= from && b < to)) return;
          const since = t - TAKES[i] * BEAT;
          take.sheet.drop(since, { stagger: 0.05, height: 500 });
          const p = span(since, 0.1, 0.35);
          take.score.text(since < 0.1 ? "" : String(Math.round(take.data.score * outCubic(p))));
          take.score.wear(lerp(50, 60 + (take.data.score - 40) * 1.4, land(span(since, 0.1, 0.6))));
          take.verdict.node.style.opacity = span(since, 0.5, 0.08);
        });
        if (show(button, b >= 6 && b < 14.5)) {
          const press = [6.5, 9.2, 11.7].reduce((s, at) => Math.max(s, 1 - Math.abs(b - at - 0.12) / 0.24), 0);
          button.style.transform = `scale(${1 - 0.08 * clamp(press)})`;
          button.style.opacity = b < 12 ? 1 : 1 - span(b, 12, 0.4);
        }

        type(send, 14.5, 16.5);

        if (show(poll, b >= 16.5 && b < 24)) {
          pollFit.drop(t - 16.5 * BEAT, { height: 400 });
          const past = VOTES.filter(([at]) => b >= at);
          const w = past.filter(([, v]) => v).length;
          const c = past.length - w;
          const recent = past.length ? land(span(t, past[past.length - 1][0] * BEAT, 0.3)) : 1;
          const share = (list) => {
            const a = list.filter(([, v]) => v).length;
            return (a + 2) / (list.length + 4);
          };
          const ratio = lerp(share(past.slice(0, -1)), share(past), recent);
          const final = land(span(b, 22, 1.2));
          const room = 940 - 20;
          const left = lerp(clamp(ratio, 0.4, 0.62) * room, 940, final);
          yes.style.left = "70px";
          yes.style.width = `${left}px`;
          yes.textContent = `Wear it ${w || ""}`;
          no.style.left = `${70 + left + 20}px`;
          no.style.width = `${Math.max(0, room - left)}px`;
          no.textContent = `Change it ${c || ""}`;
          show(no, final < 0.98);
          settled.text(b >= 22 ? "Settled." : "");
          settled.wear(lerp(50, 118, final));
        }
        type(out, 24, 27);
        if (show(end.root, b >= 27)) end.at(t - 27 * BEAT);
      };
    },
  };
})();

/* ------------------------------------------------------------------ */
/* 3. How does it fit                                                  */
/* The letters and the cloth are the same width. Loops cleanly.        */
/* ------------------------------------------------------------------ */

FILMS["how-does-it-fit"] = (() => {
  const LOOKS = [
    { text: "slim", stretch: 56, sx: 0.62, sy: 1.02, paper: "#8fd0ff", garment: "tee-white" },
    { text: "regular", stretch: 78, sx: 1, sy: 1, paper: "#ff9ecb", garment: "tee-white" },
    { text: "relaxed", stretch: 100, sx: 1.17, sy: 1.02, paper: "#ffdf5e", garment: "tee-stripe" },
    { text: "oversized", stretch: 122, sx: 1.36, sy: 1.08, paper: "#ee3f2f", garment: "tee-graphic" },
    { text: "skinny", stretch: 56, sx: 0.7, sy: 1, paper: "#8fe3b4", garment: "jeans-black" },
    { text: "straight", stretch: 78, sx: 1, sy: 1, paper: "#c9b3ff", garment: "jeans-blue" },
    { text: "baggy", stretch: 120, sx: 1.42, sy: 1, paper: "#ff8a4c", garment: "jeans-blue" },
    { text: "wide", stretch: 150, sx: 1.85, sy: 0.98, paper: "#2b50f0", ink: "#fff", garment: "trousers" },
  ];
  return {
    beats: 24,
    groove: [[0, 23.75]],
    cues: [...LOOKS.map((_, i) => [i * 2, i % 4 === 3 ? "hit" : "whoosh", 0.7]), ...Array.from({ length: 8 }, (_, i) => [i * 2 + 1, "tick"]), [16, "slam"], [16.5, "slam", 0.8], [20, "slam"], [20.5, "tick"], [21, "tick"]],
    build(stage) {
      const play = el(stage, "inset:0");
      const SIZE = 340;
      const parts = LOOKS.map((look) => {
        const g = DATA.specimens[look.garment];
        const top = look.garment.startsWith("tee");
        const h = top ? 690 : 1000;
        const w = h * g.aspect;
        const node = el(play, `left:${W / 2 - w / 2}px;top:${top ? 300 : 130}px;width:${w}px;height:${h}px;transform-origin:50% 0`, paint(g.svg));
        // The word is as wide as the cloth: solved, not eyeballed.
        const cloth = w * look.sx;
        const measureTo = clamp(cloth, 470, 940);
        const size = Math.min(SIZE, measureTo / widthOf(look.text, look.stretch));
        const text = word(play, look.text, { x: 0, width: W, y: 1185, size, align: "center", color: look.ink ?? "#000" });
        return { node, text, rest: stretchFor(look.text, size, measureTo), look };
      });
      const both = el(stage, "inset:0;background:#fff");
      const line = headline(both, ["Same closet", "every fit"], { y: 640 });
      const end = signoff(stage, { paper: "#8fd0ff", line: "Your closet, every fit." });

      return (t) => {
        const b = t / BEAT;
        if (show(play, b < 16)) {
          const now = Math.min(LOOKS.length - 1, Math.floor(b / 2));
          const since = t - now * 2 * BEAT;
          // At frame 0 the pose is already settled, so the loop has no seam.
          const p = now === 0 && t < BEAT ? 1 : land(span(since, 0, 0.6));
          const pulse = 0.035 * Math.exp(-6 * ((b % 1) * BEAT)) * (b % 2 >= 1 ? 1 : 0);
          parts.forEach((part, i) => {
            const on = i === now;
            show(part.node, on);
            show(part.text.node, on);
            if (!on) return;
            const before = LOOKS[(i + LOOKS.length - 1) % LOOKS.length];
            const sx = lerp(i % 4 === 0 ? 1.1 : before.sx, part.look.sx, p) * (1 + pulse);
            part.node.style.transform = `scale(${sx}, ${lerp(1.06, part.look.sy, p) * (1 - pulse)})`;
            part.text.wear(lerp(i % 4 === 0 ? 110 : 50, part.rest, p) * (1 + pulse));
          });
          play.style.background = LOOKS[now].paper;
        }
        if (show(both, b >= 16 && b < 20)) line.stretch((i) => land(span(t - 16 * BEAT, i * BEAT * 0.5, 0.55)));
        if (show(end.root, b >= 20)) end.at(t - 20 * BEAT);
      };
    },
  };
})();

/* ------------------------------------------------------------------ */
/* 4. Thirty days                                                      */
/* One fit a day, then the camera pulls back.                          */
/* ------------------------------------------------------------------ */

FILMS["thirty-days"] = (() => {
  // When each day arrives: beats, then halves, then quarters.
  const at = [];
  for (let i = 0, b = 0; i < 30; i++) {
    at.push(b);
    b += i < 4 ? 1 : i < 12 ? 0.5 : 0.25;
  }
  const PULL = 12.75;
  return {
    beats: 26,
    groove: [[1, 12.5], [14, 25.5]],
    cues: [...at.map((b, i) => [b, "tick", i < 12 ? 1 : 0.7]), [11.5, "riser"], [PULL + 1.25, "hit"], [21, "slam"], [21.5, "tick"], [22, "tick"]],
    build(stage) {
      const wall = el(stage, "left:0;top:0;width:1080px;height:1920px;background:#000;transform-origin:0 0");
      const CW = 216;
      const CH = 270;
      const cells = DATA.month.slice(0, 30).map((data, i) => {
        const x = (i % 5) * CW;
        const y = 300 + Math.floor(i / 5) * CH;
        const root = el(wall, `left:${x}px;top:${y}px;width:${CW + 0.6}px;height:${CH + 0.6}px;background:${data.paper}`);
        const sheet = fit(root, data, { x: 14, y: 17, width: CW - 28 });
        const day = el(root, `left:10px;top:6px;font-size:34px;line-height:1;color:${data.ink};z-index:60`, String(i + 1));
        day.className = "display";
        return { root, sheet, x, y, day };
      });
      const line = headline(wall, ["Thirty days"], { x: 60, y: 62, width: 960, color: "#fff" });
      line.stretch(1);
      const end = signoff(stage, { paper: "#ffdf5e", line: "See what you really wear." });

      return (t) => {
        const b = t / BEAT;
        if (show(wall, b < 21)) {
          let now = 0;
          while (now + 1 < at.length && b >= at[now + 1]) now++;
          const pull = inOut(span(b, PULL - 1.25, 2.5));
          // One cell fills the width; the camera steps from day to day.
          const step = now === 0 ? 1 : land(span(t, at[now] * BEAT, now < 4 ? 0.32 : 0.16));
          const from = cells[Math.max(0, now - 1)];
          const to = cells[now];
          const zoom = lerp(5, 1, pull);
          // The current day sits mid-screen, a little high: the caption covers the foot.
          const top = lerp((H - CH * 5) / 2 - 90, 0, pull);
          const cx = lerp(from.x, to.x, step) * (1 - pull);
          const cy = lerp(from.y, to.y, step) * (1 - pull);
          wall.style.transform = `translate(${-cx * zoom}px, ${top - cy * zoom}px) scale(${zoom})`;
          wall.style.background = pull > 0 ? "#000" : "transparent";
          stage.style.background = pull > 0 ? "#000" : DATA.month[now].paper;
          cells.forEach((cell, i) => {
            show(cell.root, b >= at[i]);
            if (i <= now) cell.sheet.drop(i === 0 ? 9 : t - at[i] * BEAT, { stagger: i < 4 ? 0.03 : 0.008, length: i < 4 ? 0.34 : 0.16, height: 50 });
          });
          line.root.style.opacity = span(b, PULL + 1.2, 0.2);
          line.stretch(land(span(t, (PULL + 1.25) * BEAT, 0.6)));
        }
        if (show(end.root, b >= 21)) end.at(t - 21 * BEAT);
      };
    },
  };
})();

/* ------------------------------------------------------------------ */
/* 5. Pick one                                                         */
/* Five duels with a clock. Made to be answered in the comments.       */
/* ------------------------------------------------------------------ */

FILMS["pick-one"] = (() => {
  const ROUNDS = 5;
  const FIRST = 4;
  const LONG = 4;
  const OUT = FIRST + ROUNDS * LONG;
  return {
    beats: OUT + 10,
    groove: [[1, 3.5], [FIRST, OUT - 0.25], [OUT + 1, OUT + 9.5]],
    cues: [
      [0, "slam"], [1, "slam", 0.8],
      ...Array.from({ length: ROUNDS }, (_, r) => [
        [FIRST + r * LONG, "whoosh", 0.8], [FIRST + r * LONG, "tick"], [FIRST + r * LONG + 0.5, "tick"],
        [FIRST + r * LONG + 3, "tap", 0.7], [FIRST + r * LONG + 3.5, "tap", 0.9],
      ]).flat(),
      [OUT, "hit"], [OUT + 5, "slam"], [OUT + 5.5, "tick"], [OUT + 6, "tick"],
    ],
    build(stage) {
      const open = el(stage, "inset:0;background:#ffdf5e");
      const title = headline(open, ["Pick one", "five times"], { y: 600 });
      const HALF = H / 2;
      const rounds = Array.from({ length: ROUNDS }, (_, r) => {
        const root = el(stage, "inset:0");
        const sides = [0, 1].map((side) => {
          const data = DATA.duels[r][side];
          const box = el(root, `left:0;top:${side * HALF}px;width:1080px;height:${HALF}px;background:${data.paper};overflow:hidden`);
          const width = 640;
          const sheet = fit(box, data, { x: 330, y: side ? 24 : 120, width });
          const letter = word(box, "AB"[side], { x: 70, y: side ? 60 : 160, size: 400, color: data.ink });
          return { box, sheet, letter };
        });
        const clock = el(root, `left:0;top:${HALF - 13}px;height:26px;background:#000;z-index:90`);
        return { root, sides, clock };
      });
      const ask = el(stage, "inset:0;background:#ee3f2f");
      const call = headline(ask, ["Comment", "your five"], { y: 560 });
      const hint = label(ask, "Like this: A B A A B", { y: 560 + call.height + 50, size: 60 });
      const end = signoff(stage, { paper: "#ffdf5e", line: "Fit of the week. You vote." });

      return (t) => {
        const b = t / BEAT;
        if (show(open, b < FIRST)) title.stretch((i) => land(span(t, i * BEAT, 0.5)));
        rounds.forEach((round, r) => {
          const from = FIRST + r * LONG;
          if (!show(round.root, b >= from && b < from + LONG)) return;
          round.sides.forEach(({ sheet, letter, box }, side) => {
            const since = t - (from + side * 0.5) * BEAT;
            box.style.transform = `translateX(${(1 - outCubic(span(since, -0.02, 0.2))) * (side ? 1 : -1) * W}px)`;
            sheet.drop(since - 0.06, { stagger: 0.025, length: 0.36, height: 300 });
            letter.wear(lerp(60, 128, land(span(since, 0.05, 0.5))));
          });
          round.clock.style.width = `${W * (1 - span(b, from + 1, LONG - 1))}px`;
        });
        if (show(ask, b >= OUT && b < OUT + 5)) {
          call.stretch((i) => land(span(t - OUT * BEAT, i * BEAT * 0.5, 0.5)));
          hint.node.style.opacity = span(t, (OUT + 1.5) * BEAT, 0.15);
        }
        if (show(end.root, b >= OUT + 5)) end.at(t - (OUT + 5) * BEAT);
      };
    },
  };
})();
