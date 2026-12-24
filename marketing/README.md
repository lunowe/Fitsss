# Films

Vertical 1080 × 1920, 60 fps, cut to a 120 BPM track. They are drawn from the app's own code: the
same garments, the same `layoutFit()`, the same scores. Change a drawing or a backdrop and the next
render follows.

```bash
pnpm films                                  # all of them, to marketing/out
pnpm films pick-one                         # just one
pnpm films pick-one --still 2,7,11.5        # PNGs at those beats, for checking a layout
```

Rendering needs `ffmpeg` and Playwright with Chromium on the machine. They are not dependencies of
the app: `npm i -g playwright && playwright install chromium`, then run with
`NODE_PATH=$(npm root -g)`.

| Film | Length | Hook | Post it with |
|---|---|---|---|
| `nothing-to-wear` | 14 s | "Nothing to wear?" buried under the clothes | "24 pieces. Guess how many outfits before the end." |
| `pick-one` | 17 s | Five duels against a clock | "Comment your five. Wrong answers only." |
| `date-at-eight` | 16 s | It is 7:46 and there is a date at eight | "POV: the group chat dresses you" |
| `how-does-it-fit` | 12 s | Letters and cloth stretch together | "slim, regular, relaxed, oversized. Which one are you?" |
| `thirty-days` | 13 s | One fit a day, then the camera pulls back | "I wore everything I own for 30 days" (only if you did) |

Posting notes

- Text stays clear of the caption and buttons TikTok and Reels draw over the bottom and right edge.
- The soundtrack is synthesised in `sound.ts`, so there is nothing to license. For reach, lay a
  trending sound over it at low volume, or mute it; anything near 120 BPM will still hit the cuts.
- The strongest format costs nothing to make: screen-record yourself on the **Mix** tab with your own
  closet. Shuffle until it lands, then wear it in the next shot.
- Post the story card of the winning fit of the week every Monday, and the new theme with it.

`kit.js` is the small animation toolkit, `films.js` the films. Everything on screen is a pure
function of time, so frames render in parallel and always look the same.
