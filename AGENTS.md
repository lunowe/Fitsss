<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Fitsss

Personal wardrobe app. The closet is made of abstract *blocks* (piece type + color, fit,
material, pattern, weight), not photos. Outfits are generated from those blocks. Mobile first.
Multi-user and public: treat every input as hostile and every model call as money. See `DESIGN.md` for the visual system, `src/domain` for the model.

## Commands

```bash
pnpm dev            # next dev (Turbopack) on http://localhost:3100
pnpm build          # production build, must pass before handing work back
pnpm lint           # eslint
pnpm typecheck      # tsc --noEmit
pnpm test           # vitest run
pnpm db:generate    # drizzle-kit generate (after editing src/db/schema.ts)
pnpm db:migrate     # apply migrations to DATABASE_URL
pnpm db:studio      # drizzle studio
pnpm db:seed --reset # wipe the dev closet + derived data, keep styles/catalog/art/settings, reseed
```

Local Postgres runs via Homebrew on `localhost:5432`, database `fitsss`. Env lives in
`.env.local` (see `.env.example`).

## Layout

```
src/app/page.tsx         public landing page
src/app/(app)/…          authenticated app routes (today, closet, mix, looks, trips, styles, you)
src/app/f/[id]/          public shared fit: page, vote, OG image
src/app/(auth)/…         login, register
src/domain/              pure TS model: catalog, derive, validate, stylist (compose + score), backdrops. No framework imports.
src/db/                  drizzle schema, client, migrations
src/server/              server actions and queries ("use server"); the only place that touches the db
src/lib/                 auth client/server helpers, utils
src/components/ui/       shadcn primitives (generated, restyled to DESIGN.md)
src/components/shell/    app chrome: TabBar, LargeTitleHeader, Sheet, EmptyState, Toast
src/components/silhouettes/  garment drawings: kit/ draws every piece and fit, render.ts owns pattern and ink
src/components/outfit/   FitSheet collage, layout, score
src/components/brand/    wordmark
marketing/               film sources and render script (see marketing/README.md)
src/components/closet/   closet features (grid, item sheet, add flow under closet/add/)
```

## Rules

- **Domain first.** Every attribute vocabulary lives in `src/domain`. Never hard-code a fit,
  material, pattern or color list in a component; read it from the catalog. Never add free-form
  string attributes to blocks.
- **Derived fields are computed on the server** with `derive()` at write time and stored
  denormalized. Clients never compute warmth/formality themselves.
- **It works without a key.** `composeOutfits()` is the built-in stylist. A model call is an upgrade that
  falls back to it; never show a user a "not configured" error.
- **Paid calls go through `consumeQuota()`** (`src/server/usage.ts`), always before the call.
- **Validation at the boundary.** Server actions call `validateBlockInput` on anything that came
  from the client. Return `{ ok, errors }` shaped results; do not throw for user errors.
- **Server actions over route handlers** for mutations in the web app. Queries are plain async
  functions in `src/server` called from server components. Client components receive data as
  props. The one exception is `/api/v1`, the JSON API for the native app (below).
- **Tokens only.** Colors and type come from `globals.css` tokens per `DESIGN.md`. The only raw
  hex in JSX is a garment's own color.
- **Mobile first.** Build and test at 390×844 first. Everything reachable by thumb; primary
  actions sticky at the bottom; respect safe-area insets.
- **No new dependencies without need.** Current set: next, react, tailwind v4, shadcn (radix),
  vaul, lucide-react, drizzle-orm, postgres, better-auth, zod, vitest.
- **Tests.** Domain logic has vitest unit tests next to the source (`*.test.ts`). UI is
  verified by running the app.
- **Definition of done** for any work package: `pnpm typecheck && pnpm lint && pnpm test &&
  pnpm build` all pass, and the flow was exercised in a browser at mobile width.

## Native iOS app (`ios/`)

A SwiftUI client for the same server, documented in `ios/README.md` (layout, rules, build and
simulator commands). It talks to `src/app/api/v1/*` with better-auth bearer tokens; the
handlers are thin wrappers (`src/lib/api/route.ts` `withUser`) around the same `*-core.ts`
functions the server actions use, so a rule lives in one place for both clients.

- **Keep `/api/v1` in step.** A change to the domain or a server action that the app also
  uses has to keep the matching `/api/v1` route and its JSON shape working. `GET /api/v1/catalog`
  (`src/server/catalog-payload.ts`) is how the app learns every vocabulary and drawing; never
  make the app hard-code one.
- **Tenant isolation is tested** in `src/app/api/v1/v1.test.ts` against the dev
  database. Add new per-user routes to it.
- **Definition of done** for iOS work: the touched module and the app build, `FitsssKit-Package`
  tests pass, and the flow was exercised in the simulator in light and dark mode.
