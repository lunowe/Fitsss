/* eslint-disable @typescript-eslint/no-unused-vars -- these are globals for films.js */
/* Film kit: runs in the browser. Everything on screen is a pure function of
   time, so a frame can be rendered in any order and always looks the same. */
"use strict";

const W = 1080;
const H = 1920;
/** 120 BPM. Every cut in every film lands on a beat or a clean division. */
const BEAT = 0.5;

const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const lerp = (a, b, p) => a + (b - a) * p;
/** Progress of `t` through [from, from + length], clamped to 0..1. */
const span = (t, from, length) => clamp((t - from) / length);
const outCubic = (p) => 1 - (1 - p) ** 3;
const inCubic = (p) => p ** 3;
const inOut = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
/** Cloth landing: fast, one overshoot, settled by the end. */
const land = (p) => (p <= 0 ? 0 : p >= 1 ? 1 : 1 - Math.exp(-6.5 * p) * Math.cos(9.5 * p));

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function el(parent, css = "", html = "") {
  const node = document.createElement("div");
  node.style.cssText = `position:absolute;${css}`;
  if (html) node.innerHTML = html;
  parent.append(node);
  return node;
}
const show = (node, on) => {
  node.style.display = on ? "block" : "none";
  return on;
};

let copies = 0;
/**
 * A garment drawing filling its box. Each copy gets its own pattern id: a
 * `url(#…)` that lands on a hidden copy paints nothing.
 */
const paint = (svg) => svg.replace(/([ps]-[a-z0-9-]+)(?=["')])/g, `$1-${++copies}`);
const garment = (id) => paint(DATA.pieces[id].svg);

/**
 * A fit on a 100 × 125 sheet scaled to `width`. `pose(i, node)` lets a scene
 * animate single pieces; each keeps its resting tilt.
 */
function fit(parent, data, { x, y, width, paper }) {
  const height = width * 1.25;
  const root = el(parent, `left:${x}px;top:${y}px;width:${width}px;height:${height}px;transform-origin:50% 60%;${paper ? `background:${data.paper};` : ""}`);
  const pieces = data.layout.map((p) => {
    const node = el(
      root,
      `left:${p.x}%;top:${p.y / 1.25}%;width:${p.w}%;height:${p.h / 1.25}%;z-index:${p.z}`,
      garment(p.id),
    );
    node.style.transform = `rotate(${p.rotate}deg)`;
    return { node, rotate: p.rotate };
  });
  return {
    root,
    pieces,
    /** Drops the pieces in, one after another. `p` is seconds since the cut. */
    drop(seconds, { stagger = 0.035, length = 0.42, height: from = 260 } = {}) {
      pieces.forEach(({ node, rotate }, i) => {
        const p = land(span(seconds, i * stagger, length));
        node.style.transform = `translateY(${-(1 - p) * from}px) rotate(${rotate - (1 - p) * 9}deg)`;
        node.style.opacity = seconds < i * stagger ? 0 : 1;
      });
    },
  };
}

/** Slim letters need air, wide ones can sit closer. */
const tracking = (stretch) => `${lerp(0.012, -0.02, clamp((stretch - 55) / 45))}em`;
function wear(node, stretch) {
  const s = clamp(stretch, 50, 150);
  node.style.fontStretch = `${s}%`;
  node.style.letterSpacing = tracking(s);
}

const measure = document.createElement("span");
function widthOf(text, stretch) {
  if (!measure.isConnected) {
    measure.className = "display";
    measure.style.cssText = "position:absolute;visibility:hidden;font-size:200px;white-space:pre";
    document.body.append(measure);
  }
  measure.textContent = text;
  wear(measure, stretch);
  return measure.getBoundingClientRect().width / 200;
}
/** The font-stretch at which `text` is `width` wide at `size` px. */
function stretchFor(text, size, width, lo = 50, hi = 150) {
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (widthOf(text, mid) * size > width) hi = mid;
    else lo = mid;
  }
  return lo;
}

/**
 * Lines justified by fit: each fills `width` through the width axis alone.
 * `stretch(p, from)` animates from slim (p = 0) to its resting width (p = 1).
 */
function headline(parent, lines, { x = 70, y, width = 940, size, color = "#000", leading = 0.88 }) {
  const root = el(parent, `left:${x}px;top:${y}px;width:${width}px;color:${color}`);
  const fitting = size ?? Math.min(...lines.map((l) => width / widthOf(l, 58)));
  const rows = lines.map((text, i) => {
    const node = el(root, `left:0;top:${i * fitting * leading}px;font-size:${fitting}px;line-height:1;white-space:pre`, text);
    node.className = "display";
    return { node, rest: stretchFor(text, fitting, width) };
  });
  return {
    root,
    rows,
    size: fitting,
    height: lines.length * fitting * leading,
    stretch(p, from = 62) {
      rows.forEach(({ node, rest }, i) => {
        const q = typeof p === "function" ? p(i) : p;
        wear(node, lerp(from, rest, q));
      });
    },
  };
}

/** One line of display type; `wear` sets its width in percent. */
function word(parent, text, { x = 70, y, size, color = "#000", align = "left", width = 940 }) {
  const node = el(parent, `left:${x}px;top:${y}px;width:${width}px;text-align:${align};font-size:${size}px;line-height:1;white-space:nowrap;color:${color}`, text);
  node.className = "display";
  return { node, wear: (stretch) => wear(node, stretch), text: (s) => (node.textContent = s) };
}

function label(parent, text, { x = 70, y, size = 44, color = "#000", align = "left", width = 940, weight = 700 }) {
  const node = el(parent, `left:${x}px;top:${y}px;width:${width}px;text-align:${align};font:${weight} ${size}px/1.2 Inter, sans-serif;letter-spacing:-.01em;color:${color}`, text);
  return { node, text: (s) => (node.textContent = s) };
}

/** The end card: the name, putting on its three fits one beat at a time. */
function signoff(parent, { paper = "#ff9ecb", ink = "#000", line = "Shuffle your closet." } = {}) {
  const root = el(parent, `inset:0;background:${paper}`);
  const size = 246;
  const mark = el(root, `left:70px;top:720px;font-size:${size}px;line-height:1;white-space:nowrap;color:${ink}`, "<span>Fit</span><span>s</span><span>s</span><span>s</span>");
  mark.className = "display";
  const letters = [...mark.children];
  const tag = label(root, line, { y: 1000, size: 56, color: ink });
  return {
    root,
    at(seconds) {
      const [, a, b, c] = letters;
      a.style.fontStretch = "60%";
      a.style.letterSpacing = "0";
      b.style.fontStretch = `${lerp(60, 100, land(span(seconds, BEAT * 0.5, 0.45)))}%`;
      c.style.fontStretch = `${lerp(60, 150, land(span(seconds, BEAT, 0.55)))}%`;
      const p = land(span(seconds, 0, 0.4));
      mark.style.transform = `translateY(${(1 - p) * -90}px)`;
      const q = outCubic(span(seconds, BEAT * 1.5, 0.3));
      tag.node.style.opacity = q;
      tag.node.style.transform = `translateY(${(1 - q) * 24}px)`;
    },
  };
}

/** name -> { beats, build(stage) => update(seconds), cues: [beat, sound][] } */
const FILMS = {};
let update = null;

async function load(name) {
  await Promise.all([document.fonts.load("900 100px Anybody"), document.fonts.load("700 40px Inter")]);
  const stage = document.getElementById("stage");
  stage.innerHTML = "";
  const film = FILMS[name];
  update = film.build(stage);
  update(0);
  return { seconds: film.beats * BEAT, cues: film.cues.map(([beat, sound, level = 1]) => [beat * BEAT, sound, level]), groove: film.groove.map(([a, b]) => [a * BEAT, b * BEAT]) };
}
const seek = (seconds) => update(seconds);
