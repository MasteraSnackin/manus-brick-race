# Manus Brick Race — implementation plan

## Product summary

A friends-only, digital brick-building race. A creator captures an image or enters a short prompt, receives a generated brick set (parts list, build steps, 3D preview), revises it through a short chat, locks it, and races to assemble it. Finishing awards accuracy stars and records a time. The creator can open a private room, share an invite code/link, and everyone in the room sees a friends leaderboard. A prebuilt demo set and demo room make the whole loop reviewable without AI keys.

Everything is digital-only and friends-only. No public listing or scrape endpoint exposes uploads. UI copy never claims official LEGO licensing.

## Stack and serving

- Existing `web-db-user` starter: React 19 + Vite + Tailwind 4 + shadcn/Radix, Express + tRPC v11, Drizzle ORM on the managed MySQL database.
- Three.js (plain, no react-three-fiber) for the brick scene: beveled bricks with studs, orbit controls, drop-in animations, current-step ghosts, and ghost-run replay.
- Generation, revision, scoring, invite authorization and all persistence run on the server (tRPC procedures). The browser only sends a compact color grid for uploads (max 10×10), never a full image, and stores a small thumbnail for cards.
- `server/brick/*` holds pure, testable modules (templates, image brickifier, step/part builder, revision engine, scoring, brand filter). `server/store.ts` defines a repository interface with two adapters: Drizzle/MySQL when `DATABASE_URL` is set, and a JSON-file store otherwise, so `pnpm dev` runs locally with zero external services.
- Routes: `/` (create + demos), `/studio/:id` (preview, revise, lock, invite), `/j/:code` (join), `/room/:code` (leaderboard), `/race/:id` (solo/room race), `/404`.

## Data model (MySQL, `drizzle/schema.ts`)

- `brick_sets` — id, title, sourceType (`prompt` | `image` | `demo`), prompt, description, `data` JSON (grid + bricks + steps + parts + baseplate), thumbnail (small data URL for image sets), accent, ownerTokenHash (SHA-256), ownerName, isDemo, status (`draft` | `locked`), revisionCount, chat JSON, timestamps.
- `rooms` — id, unique 6-char invite code, setId, name, creatorPlayerId, creatorName, createdAt.
- `room_members` — id, roomId, playerId, name, joinedAt; unique (roomId, playerId).
- `runs` — id, setId, roomId nullable, playerId, playerName, timeMs, misses, stars, mode (`race` | `journey`), events JSON, createdAt. Solo runs have no room; room runs power the leaderboard.

## Domain model (`shared/brick.ts`)

- Brick: `{ id, x, y, z, color }`, 1×1×1 units on an integer grid, y-up in 3D (grid z is height).
- Step: ordered group of bricks that share a color and layer; 2–5 bricks per step, 8–16 steps per set. The step is the unit of placement in a race.
- Part: color + count aggregated from bricks; plus the baseplate.
- Scoring: stars from first-try accuracy (0–1 misses → 3, 2–3 → 2, 4+ → 1), leaderboard sorted by finish time, then stars, then misses. Server recomputes stars from misses and validates event/step coverage.

## Server modules

- `server/brick/templates.ts` — 12 deterministic prompt templates (rocket, house, tree, heart, duck, robot, castle, flower, car, trophy, cat, mountain) built from voxel primitives; keyword matching with a hashed fallback.
- `server/brick/image.ts` — quantizes the client's downsampled RGB grid to the brick palette and builds a bas-relief mosaic (1–2 brick heights from luminance) on a baseplate.
- `server/brick/build.ts` — validation, step chunking, parts aggregation, palette/accent extraction, deterministic shuffle helpers.
- `server/brick/revision.ts` — deterministic chat-revision engine: recolor, rainbow, taller/shorter, bigger/smaller, simplify/detail, symmetrical, base toggles, brightness; always returns a friendly reply describing what changed; appends to the chat log.
- `server/brick/scoring.ts` — `starsFor`, `accuracy`, run validation, leaderboard ranking.
- `server/brick/brandFilter.ts` — `brandHeavyFilter()` stub: logs warnings for brand-heavy terms, returns `{ allowed: true, warnings }` today; documented as the future public-share blocking hook.
- `server/brick/seed.ts` — idempotent demo sets (`demo-rocket`, `demo-house`, `demo-heart`), demo room `DEMO`, and three sample leaderboard runs.
- `server/store.ts` + `server/store-memory.ts` + `server/db.ts` — repository and adapters.
- `server/routers.ts` — `sets.create/get/listMine/revise/lock`, `rooms.create/get/join`, `runs.submit/best`.

## Client modules

- `components/BrickScene.tsx` — reusable Three.js stage: orbit/zoom, auto-rotate, baseplate, assembled bricks, pulsing current-step ghosts (clickable), drop-in animation, ghost-run bricks, confetti particles.
- `components/BrickIcon.tsx`, `BrickStack.tsx` — SVG studded brick shapes for palette cards, parts and set cards.
- `pages/Home.tsx` — poster hero with a live demo build, Upload/Prompt creator with error states, Your builds (local owner tokens), demo cards, how-to strip.
- `pages/Studio.tsx` — workbench: 3D stage + step scrubber, Steps/Parts tabs, chat revise rail, lock, invite panel with copy link and creator key.
- `pages/Race.tsx` — lobby (mode toggle: Race/Journey), countdown, timer HUD, step indicator, live stars, part tray, 3D placement, finish overlay with stars/time/misses, ghost race, save retry.
- `pages/Join.tsx` — invite landing, name entry, invalid-invite error.
- `pages/Room.tsx` — friends leaderboard, members, invite copy, race CTA, 5s refresh.
- `lib/identity.ts` — player id/name and per-set creator keys in localStorage (documented auth stub).

## Design

Styles considered: Danish toy-workshop modern (p=0.07); neo-brutalist playroom (p=0.05); soft-tech glass studio (p=0.04). Chosen: **Danish toy-workshop modern**.

- **Design Movement**: Mid-century Danish toy workshop crossed with Swiss poster design — warm paper, chunky toy geometry, bold flat color and precise grids.
- **Core Principles**: (1) Everything looks pick-up-able: cards, chips and buttons have physical depth and studs. (2) The model is the hero; chrome stays quiet around it. (3) Honest play: big timer numerals, clear step cues, no dark patterns. (4) Poster-like color blocking, never gradient soup.
- **Color Philosophy**: Warm paper cream (`#FAF5E9`) like an instruction booklet; ink (`#17171F`) for type; signature cobalt (`#2447D8`) for trust and focus; brick red (`#E23B34`) for action and race energy; sunshine (`#F5C242`) for stars; grass (`#2E9E5B`) for success. Colors are used as flat blocks with 1px ink outlines, not glows.
- **Layout Paradigm**: The desktop studio is a workbench: a large sticky 3D stage on the left, a build sheet in the middle, a chat rail on the right. Home is an asymmetric poster: oversized wordmark and controls on the left, a live 3D rocket on the right, tilted sticker cards. Race is full-bleed stage with floating HUD chips in the corners.
- **Signature Elements**: (1) Subtle stud-dot grid background. (2) Brick-shaped buttons/chips with a solid 3px bottom edge that compresses on press. (3) Step badges shaped like 1×2 bricks with studs.
- **Interaction Philosophy**: Everything snaps. Buttons press down 2px; placed bricks drop with a small overshoot; completing a step flashes a stud ring. Studio is calm and exploratory; race is focused but friendly.
- **Animation**: 180–260 ms `cubic-bezier(0.34, 1.56, 0.64, 1)` for pop/snap; 320 ms brick drops with slight overshoot; slow auto-rotation (0.15 rad/s) that stops on interaction; brick-shaped confetti in brand colors; Journey mode uses 1.2 s fades and no confetti. Respect `prefers-reduced-motion`.
- **Typography System**: Fredoka 600/700 for the wordmark, headings and timer; DM Sans 400/500/700 for body and UI; JetBrains Mono for invite codes and times where alignment matters. Self-hosted WOFF2 files.
- **Brand Essence**: A friendly build-and-race studio where your picture becomes a brick set and your friends try to beat your time. Personality: playful, precise, welcoming.
- **Brand Voice**: Short, tactile, upbeat. Example lines: “Your picture, stacked.” / “Snap it. Race it. Pass it on.”
- **Wordmark & Logo**: “BRICK RACE” set in chunky Fredoka, with a cobalt 2×2 studded brick mark replacing the counter of the R; the mark doubles as the favicon. “Manus” appears as a small kicker above.
- **Signature Brand Color**: Studio cobalt `#2447D8`.

## Project structure

```
client/src/
  pages/        Home, Studio, Race, Join, Room, NotFound
  components/   BrickScene, BrickIcon, BrickStack, Header, HowToPlay, Leaderboard, StepRail, PartTray, ChatPanel, InvitePanel
  lib/          identity, format helpers, trpc
server/
  brick/        types/build/templates/image/revision/scoring/brandFilter/seed (+ tests)
  store.ts, store-memory.ts, db.ts, routers.ts
shared/         brick.ts (types, palette, scoring, time formatting)
drizzle/        schema + generated migrations
```

## Delivery checklist

- `pnpm check`, `pnpm test`, `pnpm build` pass.
- Seed demo works with no AI keys and no database (memory store) as well as with the managed DB.
- README covers what it is, run commands, creator/friend play, scoring, scope, stubs, privacy/IP guardrails, brand-filter hook, architecture extension points.
- `.env.example`, `manus-routes.json`, robots/noindex, logo metadata.
