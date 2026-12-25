# Fitsss

Shuffle your closet. Fitsss draws the clothes you own as flat garments, works out which of them go
together for today's weather, and lets your friends vote on the result. No photos.

## What is in it

- **Welcome**: tap what you own, watch the number of possible outfits climb.
- **Today**: a fit is waiting every morning. Swipe, tap a garment to swap it, wear it.
- **Mix**: the closet as a slot machine, with a live score.
- **Looks**: saved fits, a monthly log of what you wore, and pictures to copy.
- **Fit of the week**: one theme, head-to-head votes, one winner.
- **Share**: a public link friends can vote on, and a story card for TikTok and Instagram.

## Run it

Needs Node 22, pnpm and Postgres.

```bash
pnpm install
createdb fitsss
cp .env.example .env.local     # set DATABASE_URL and BETTER_AUTH_SECRET (openssl rand -hex 32)
pnpm db:migrate
pnpm db:seed                   # optional: dev@fitsss.local with 25 pieces
pnpm dev                       # http://localhost:3100
```

It works fully without an API key: a built-in stylist composes and scores outfits. Set
`ANTHROPIC_API_KEY` to have Claude answer written requests ("oversized, no black"), read
inspiration pictures and keep taste notes. Paid calls are capped per user and per day, see
`.env.example`.

## Going public

- Set `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` to the real origin before building.
- There is no mail provider yet, so there is no password reset or email verification. Add one before
  a real launch: `sendResetPassword` and `emailVerification` in `src/lib/auth.ts`.
- Sign-in rate limits are kept in memory per server instance.
- Weather uses the public Open-Meteo and Nominatim services, which are not meant for heavy traffic.
- Publish an imprint, a privacy notice and terms for the countries you serve.

`AGENTS.md` has the architecture and rules, `DESIGN.md` the visual system, `marketing/README.md` the
films.
