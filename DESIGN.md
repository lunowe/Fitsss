# Fitsss design system

Two layers. The **chrome** is quiet and native: neutral surfaces, inset lists, bottom sheets,
system type. The **fits** are loud: flat garment drawings on a full-bleed sheet of coloured
studio paper. All the brand's colour and personality lives in the fits and in the display type.
Mobile first; the desktop layout is the mobile layout centered at max 480px (the landing page is
the one responsive exception).

## Principles

1. **The fit is the picture.** Whenever an outfit is on screen it is a `FitSheet` on its backdrop,
   as large as the layout allows. Never small glyphs floating on grey.
2. **Colour comes from paper and cloth.** Chrome stays neutral. Backdrops are only ever used
   behind clothes (or a full-bleed brand moment), never as button or card decoration.
3. **Letters have fits too.** The display face, Anybody, runs from slim to oversized. Width is the
   expressive axis: use it to say something (a score, a fit name, the wordmark), one move per screen.
4. **Play first.** Shuffling is instant, tactile and free. No account wall, permission prompt,
   API key or spinner between a tap and an outfit.
5. **Few clicks, native feel.** 44px targets, safe areas, press feedback, sheets over modals.
6. **Banned:** gradients, glass cards, drop shadows on cards, emoji as icons, all-caps labels,
   eyebrow labels, middle-dot meta strings, trailing arrows in buttons, one accented word in a headline.

## Backdrops (`src/domain/backdrops.ts`)

Eight papers: bubblegum, sky, butter, mint, tangerine, lilac, cobalt, tomato. `backdropFor()` picks
one that separates from the garments, stable per outfit, so a fit looks the same on every surface.
Text on a backdrop uses that backdrop's `ink`.

## Fits (`src/components/outfit`)

- `FitSheet` / `OutfitSheet`: the collage, 4:5, sizes to its container, radius 24px (20px in grids).
  `enter` drops the pieces in one by one; use it when a fit is revealed, not on every render.
- `layoutFit()` in `layout.ts` is the single source of composition for app, share images and films.
- `ScoreBadge`: the 0 to 100 fit score in display type; the number gets wider as the fit gets better.
  `ScoreBreakdown` explains it. Scores come from `scoreFit()` and are never invented.

## Tokens

Defined once in `src/app/globals.css` under `@theme` and consumed as Tailwind classes
(`bg-bg`, `text-label-2`, `bg-fill`, `text-tint`, `border-separator`, ...). Never hard-code hex in
components except when rendering a garment color.

| Token | Light | Dark | Tailwind |
|---|---|---|---|
| `--color-bg` | `#f2f2f7` | `#000000` | `bg-bg` (grouped background) |
| `--color-card` | `#ffffff` | `#1c1c1e` | `bg-card` |
| `--color-card-2` | `#f2f2f7` | `#2c2c2e` | `bg-card-2` (elevated / nested) |
| `--color-label` | `#000000` | `#ffffff` | `text-label` |
| `--color-label-2` | `rgb(60 60 67 / .78)` | `rgb(235 235 245 / .66)` | `text-label-2` |
| `--color-label-3` | `rgb(60 60 67 / .36)` | `rgb(235 235 245 / .3)` | `text-label-3` (icons only, fails AA for text) |
| `--color-separator` | `rgb(60 60 67 / .2)` | `rgb(84 84 88 / .6)` | `border-separator` |
| `--color-fill` | `rgb(120 120 128 / .12)` | `rgb(120 120 128 / .24)` | `bg-fill` (secondary buttons, chips) |
| `--color-fill-2` | `rgb(120 120 128 / .2)` | `rgb(120 120 128 / .32)` | `bg-fill-2` (pressed) |
| `--color-tint` | `#2b50f0` | `#93a8ff` | `text-tint` `bg-tint` |
| `--color-ink` | `#000000` | `#ffffff` | `bg-ink` (primary button) |
| `--color-ink-fg` | `#ffffff` | `#000000` | `text-ink-fg` |
| `--color-destructive` | `#d70015` | `#ff6961` | |
| `--color-success` | `#1f8a3b` | `#30d158` | |

Dark mode follows `prefers-color-scheme` (the `.dark` class also works). Both palettes must be
defined; never let a color exist only in one mode.

## Typography

Two voices. **Display** is Anybody (self-hosted variable font, OFL): `text-display` plus a width
utility `wear-slim` / `wear-regular` / `wear-relaxed` / `wear-oversized`; large titles and title 1 use
it too. **Text** is the system stack: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter",
system-ui, sans-serif`. Every new `text-*` utility must also be registered in `src/lib/utils.ts`,
or `cn()` drops it. Numerals use `tabular-nums` where they align in columns.

| Role | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| Large title | 36 / 40 | 850 display | -0.6px | Page masthead, collapses on scroll |
| Title 1 | 28 / 32 | 850 display | -0.4px | Sheet titles |
| Title 2 | 22 / 28 | 700 | -0.2px | Section titles |
| Title 3 | 20 / 25 | 600 | | Card titles |
| Headline | 17 / 22 | 600 | | Row titles, buttons |
| Body | 17 / 22 | 400 | | Default text |
| Callout | 16 / 21 | 400 | | Secondary text in cards |
| Subhead | 15 / 20 | 400 | | Row subtitles |
| Footnote | 13 / 18 | 400 | | Captions, section footers |
| Caption | 12 / 16 | 400 | | Swatch labels, badges |

Section headers above grouped lists: Subhead semibold, sentence case, `text-label-2`, 16px inset.

## Shape and depth

- Radius: fits 24px, sheets 28px top corners, rows and wells 12px, buttons and chips fully round,
  swatches circular, thumbnails 10px.
- No drop shadows on cards. Elevation is expressed by background level (`bg` → `card` → `card-2`).
  Sheets and popovers may use one soft shadow `0 -8px 32px rgb(0 0 0 / .12)`.
- Hairline separators, inset 16px from the left inside lists.

## Spacing

4px grid. Page horizontal padding 16px. Vertical rhythm between grouped sections 24px. Row min
height 44px, row padding 12px 16px. Bottom of every scrollable page reserves space for the
tab bar plus safe area (`pb-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+16px)]`).

## Core components (`src/components/ui` and `src/components/shell`)

- **LargeTitleHeader** — large title plus optional trailing action; collapses to a centered
  17px semibold inline title in a blurred bar once the large title scrolls out.
- **TabBar** — fixed bottom, 49px plus safe area, `backdrop-blur-xl bg-card/80`, hairline top
  border. Five tabs: Today, Closet, Mix, Looks, You. Icons lucide 24px, label 11px. The active tab is
  ink and bold. Styles and Taste live under You, Inspo under Looks.
- **InsetGroup / Row** — rounded 12px card containing rows with hairline separators; row has
  leading icon or swatch, title, optional subtitle, trailing value or chevron.
- **Sheet** — vaul drawer with grabber, `bg-card`, top radius 16px, content padding 16px,
  sticky footer for the primary action. Use for pickers, item detail, cart review.
- **Button** — `primary` (ink fill, 50px, Headline), `secondary` (fill, tint text),
  `plain` (tint text), `destructive`. Press: `active:scale-[0.98] active:opacity-90`,
  150ms ease-out.
- **Chip** — 38px pill (44px hit area), `bg-fill`, Subhead; selected: ink fill with ink-fg text.
- **SegmentedControl** — iOS style, `bg-fill` track, white/card sliding thumb.
- **Swatch** — 36px circle of the garment color; very light colors get a 1px separator ring;
  selected state adds a 2px tint ring with 2px gap and a check mark in contrasting color.
- **Silhouette** — tinted technical-flat drawing of a piece type
  (`src/components/silhouettes`), fill = garment hex, thin ink outline whose colour is picked
  from the garment's own lightness so white pieces read on white cards and black ones on dark.
- **EmptyState** — 44px lucide icon in `text-label-3`, Title 3, Callout body, one primary
  button.
- **Toast** — ink pill above the action bar, single line, auto dismiss 2.5s, one at a time.

## Motion

- State changes 150 to 200ms ease-out. Sheets use vaul's spring. Collapsing headers are
  scroll driven, not animated.
- `--ease-land` is the brand easing: a soft landing with one overshoot, for anything made of cloth.
  `fit-drop` uses it. Reels, reveals and scores may move because the user asked; nothing loops on
  its own inside the app. Everything respects `prefers-reduced-motion`.

## Silhouettes

`render.ts` is the one place that decides how a garment looks: its art, how its **fit** stretches it
(oversized is visibly wider than fitted), and its **pattern** (stripes, checks, print, graphic, logo,
texture, colour block). Always pass `{...silhouetteOf(block)}` so none of that is lost.
`garmentSvg()` returns the same drawing as a string with no CSS variables, for images and films.

Most piece types render a **technical-flat garment drawing**: front view only, cropped to the
art plus 4% padding so every icon fills its box the same way, and drawn with three custom
properties the component supplies — `--icon-fill` (the garment's own colour), `--icon-fill-2`
(collars, cuffs, soles; a shade of the garment colour unless the piece has a real second colour)
and `--icon-stroke` (the outline). Strokes carry `vector-effect="non-scaling-stroke"`, so the
line weight stays constant from 26 to 168px.

The outline contrasts with the *garment*, not with the theme: `Silhouette` measures the piece
colour's lightness and inks it black at 62% or white at 72%. A colour it cannot measure (a
`var()` from the add flow) falls back to `var(--color-label)` at 70%.

The art lives in `src/components/silhouettes/art`, one SVG per drawing plus a generated
`index.ts` registry, and `mapping.ts` says which type (and variant) uses which drawing. Both are
produced by `scripts/import-icons.mjs` from the source illustrations — never hand-edit them.

The few types with no drawing (skirt, sandals, belt, sunglasses, watch, dress, jumpsuit) fall
back to the hand-drawn glyphs in `glyphs.ts`: one per `SilhouetteId` in `src/domain/types.ts`,
64×64 viewBox, front view, centered, filled with `currentColor`, 1.5px ink outline.
