# Manus Brick Race

A friends-only, digital toy-brick building game. A creator turns a photo or a short prompt into a playable brick set, revises it in chat, locks it, and invites friends to race the build against a running timer. Finishers earn accuracy stars, and everyone in the room sees a shared leaderboard that updates live. After one finished race, a re-race includes a translucent ghost of the player's best run — or a friend's best run when you are in the same room. A first-visit practice overlay teaches the two-tap rhythm, the race pauses if you leave the tab, and a shareable result card (native Web Share or PNG download) makes finishes easy to pass on. Friends can remix a finished build into their own private studio copy.

Manus Brick Race is an independent fan project. It is not affiliated with, sponsored by, or endorsed by the LEGO Group, and it does not claim any official licence. All builds are original digital voxel models.

**Play it:** https://brickrace-ha6q5r6i.manus.space  
**Demo video:** https://files.manuscdn.com/user_upload_by_module/session_file/310419663032168299/zqZiEAKAbUtkgWrz.mp4  
**Submission package:** [SUBMISSION.md](SUBMISSION.md)

## Quick start

Requirements: Node.js 20+, pnpm 9+ (npm works too).

```bash
pnpm install
cp .env.example .env      # optional; DATABASE_URL stays commented out by default
pnpm dev                  # http://localhost:3000
```

No AI provider key is needed. Without `DATABASE_URL`, the server falls back to a JSON store at `.data/brickrace.json`, so the whole loop works with zero external services. With `DATABASE_URL` set, apply the schema first:

```bash
pnpm db:push              # generate + apply Drizzle migrations
pnpm dev
```

Useful commands:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Express + Vite development server on `PORT` (default 3000) |
| `pnpm build` / `pnpm start` | Production build and static/API server |
| `pnpm check` | TypeScript type check |
| `pnpm test` | Vitest unit tests (scoring, schema, generator and build pace, revisions, image mosaic, brand filter, creator-key backups) |
| `pnpm db:push` | Generate and apply Drizzle migrations |

### Demo path (no upload needed)

The app seeds three locked demo sets (Orbit Rocket, Sunny Cottage, Pocket Heart) and a demo room named **Demo Builders** with three sample finishes. Open **Race a demo** on the home page, or go straight to `/j/DEMO` to join the room, `/room/DEMO` for the leaderboard, or `/race/demo-rocket` for a solo race.

## How to play

### Creator: Capture → Generate → Revise → Lock → Invite

1. On the home page, pick **Upload a photo** (JPG, PNG or WebP, up to 8 MB) or **Type a prompt** (for example “a red rocket with blue fins”). Choose a **Build pace** — Quick (8×8 photo, 6–8 steps), Standard (10×10, 6–12) or Detailed (12×12, up to 16) — then add an optional title and your builder name.
2. **Generate** creates a brick set: a 3D preview, an ordered step list, a parts list by colour, and a baseplate. Photos are sampled at 24×24, area-averaged down to an adaptive 8×8, 10×10 or 12×12 stud mosaic, matched to the closest brick colours in CIE Lab space, and given a selective bas-relief only where the photo has bright contrast. Prompts match one of twelve voxel templates.
3. The studio shows the build with a step scrubber, step cards and the parts list. Use the chat panel to revise it: try “more red”, “make it taller”, “simpler”, “more detail”, “mirror it”, “add a base”, “rainbow”, or “make it blue”. Every revision returns a reply and updates the 3D view live.
4. **Lock build** freezes the design so every racer assembles the same set. Locked sets cannot be revised.
5. **Create invite room** on a locked set generates a six-character room code and an invite link (`/j/<CODE>`). Share either one. The creator key card can reopen the studio in another browser; keep it private.
6. **Duplicate** in the studio (or **Remix** in a room) makes a fresh draft copy owned by you, with its own creator token. The copy can be revised, locked and given a new room; the original stays untouched. **CSV** in the steps/parts panel exports the parts list and step order for building offline.
7. **Your builds** on the home page supports title search, plus **Export keys** and **Import keys**. The downloaded JSON contains raw creator keys, so keep it private; importing merges keys on another browser without replacing existing ones.

### Friend: Open invite → Name → Race → Leaderboard

1. Open the invite link, enter a builder name, and press **Join the race**.
2. On a first visit, a short **practice overlay** walks through picking a part and placing it with no timer. Press **Start the race**. After a 3-2-1 countdown, the timer runs. Each step shows one correct colour and its accessibility symbol; pick that card from the four-part tray (number keys 1–4 work too). A wrong card adds a miss and shakes. Then tap the glowing ghost bricks in the 3D view (or press **Place the brick** / Enter) to snap the whole step into place. Step, miss and finish changes are announced to screen readers. The mobile layout keeps a sticky timer/step/stars strip above a shorter stage and a larger tray.
3. Finish to see finish time, misses, accuracy percentage, 1–3 accuracy stars and a collapsible step-split breakdown (with ghost deltas when a ghost is active). The result is saved to the room automatically; if saving fails, **Retry saving** keeps the result on screen. **Share result card** opens native sharing where available or downloads a 1080×1350 PNG rendered locally. In a room, the card also includes a scannable invite QR and the share payload carries the join URL. Leaving the tab mid-race pauses the clock with a Resume overlay; refreshing or closing warns first.
4. **Race again** to retry, open the room leaderboard, or **Remix** the build into your own studio. The room page opens an SSE stream for live leaderboard and presence updates (falling back to polling if the stream is unavailable), shows who is currently **here** or **racing**, and offers **Start a rematch** once a time exists.
5. **Ghost re-race:** after one finished race, start another race on the same build. A translucent ghost of the player's best run appears as that run's recorded step times elapse, with a live ahead/behind delta and a "ghost finished" banner. In a room, pick any friend with a finish to race their ghost instead. Toggle the ghost on/off during the lobby or race. There is no ghost on the first run or in Journey mode.

### Journey mode

The lobby toggle switches to a calm completion: no visible clock during the build, no live star pressure, and a soft finish panel with no confetti, no finish time and no room rank. The tab-blur pause still applies. Journey finishes are stored and counted on the room page but are deliberately excluded from the race leaderboard.

## Scoring

Each step is clean when the player's cumulative miss count did not increase between the previous step and that step. The clean ratio is:

```
clean ratio = clean steps / total steps
```

Stars are awarded from that ratio:

| Clean ratio | Stars |
| --- | --- |
| ≥ 90% | ★★★ |
| ≥ 70% | ★★☆ |
| below 70% | ★☆☆ |

The room leaderboard keeps each player's **best race-mode run** (fastest `timeMs`). It sorts by finish time ascending, then stars descending, then misses ascending, then the earlier finish. Ties are therefore broken by accuracy, not by who submitted last. The server recomputes stars from the submitted per-step events and rejects malformed runs (missing steps, out-of-order times, decreasing miss counts, impossible duration).

Times are client-reported and only shape-validated. The auth and anti-cheat layers are deliberate stubs (see below); do not treat this as a competitive ranking service.

## Privacy and IP guardrails

**Private by default.** Uploads and generated sets are visible only to the creator (via a per-set creator token stored in that browser) and to members of a room created for that set (via the room invite code). The API has no public gallery, search, or scrape endpoint:

- `sets.demos` returns only the three seeded demo IDs.
- `sets.listMine` requires the caller to present the creator tokens for the sets it returns.
- `sets.get` requires either the creator token or a valid room invite code; demo sets are the only public exception.
- `sets.revise` and `sets.lock` require the creator token — invitees can race a set but never change it.
- `rooms.get` and `rooms.join` require a room code (3–12 characters; generated codes are six characters, and the seeded demo room is `DEMO`).
- `runs.submit` requires the room code or a creator token, and the run must match the room's set.
- `runs.best` normally reads the caller's own run; reading a friend's ghost requires a room code and verifies that the target is a member of that room.
- The app sends `noindex` and a `Disallow: /` robots file. Invite codes are not listed anywhere.

**Uploads are reduced, not stored.** The original photo never leaves the browser. The client downsamples it to a 24×24 colour grid plus a 360 px JPEG thumbnail; only those are sent to the server. The server area-averages that sample to the mosaic size chosen by build pace. There is no image file storage bucket or public asset URL for user uploads.

**Creator tokens.** Each set gets a random 32-character creator token. The server stores only its SHA-256 hash and returns the raw token once to the creator's browser, where it lives in `localStorage` (key `brickrace.owners.v1`). Losing the browser or clearing storage loses editing access unless the creator copied the key from the studio's creator-key card or exported a **Your builds** key backup. The backup contains raw bearer keys and is intentionally private. This is an auth stub, not production account security.

**Brand filter stub.** `server/brick/brandFilter.ts` exposes `brandHeavyFilter(text)`. It scans prompts for a list of brand-heavy terms, logs a `console.warn` when one is found, and always returns `allowed: true` today. The return shape already carries `flagged` and `warnings`, so a future public-share flow can block or queue review when `allowed` becomes `false`. It is wired into `sets.create` and is intentionally a no-op for private generation. The UI never calls a build “official”, “licensed”, or “LEGO”; all disclaimers say independent fan project.

## Known stubs and scope

This is a complete, playable loop, not a production platform.

- **AI generation** — no AI keys are used. `server/brick/build.ts` is a deterministic procedural brickifier: prompt keywords select one of twelve voxel templates, and image grids pass through an area downsampler, an edge-preserving cleanup, CIE Lab palette matching with orphan-speckle removal, and a selective bas-relief highlight layer. Replace these two functions with a real model adapter that returns `BrickSetData`; the rest of the pipeline stays the same.
- **Chat revision** — `server/brick/revision.ts` is a deterministic keyword engine, not an LLM. It handles colours, height, size, simplify/detail, symmetry, base changes and brightness, then falls back to a palette swap.
- **Auth** — player identity is a random local ID plus a display name in `localStorage`. There are no passwords, OAuth accounts, or server sessions for players. Creator tokens and room codes are bearer secrets.
- **Score integrity** — finish times and step events are client-reported. The server validates shape and ordering but cannot prove a human played fairly.
- **Room presence** — the "here / racing" indicators use an in-memory heartbeat map with a 25-second TTL. The room page uses SSE for immediate updates and falls back to a five-second poll; the subscriber map is also in memory. Presence and live updates reset when the server restarts and are not shared across multiple server instances. Rooms do not expire yet.
- **Brand filter** — see above; always allows today and exists as the documented hook for future public sharing.
- **Physical export** — not built. The model is a 1×1 voxel grid, not a legal brick layout with merged 2×4 parts, stability checks, or an LDraw/CSV export.

Out of scope by design: public galleries, public share links for private sets, official-brand asset scraping, real-money features, and native mobile apps. The race is mobile-first for short sets, while desktop remains the primary building surface. Three.js loads lazily only when a 3D scene is needed; the renderer caps device pixel ratio at 2, and a lightweight isometric 2D fallback keeps the build playable when WebGL is unavailable.

## Architecture

```
client/src/pages/          Home (capture + build pace + demos), Studio (preview/revise/lock/invite),
                           Race (lobby/practice/countdown/tray/ghost/finish), Join (invite), Room (leaderboard/presence)
client/src/components/     BrickScene (Three.js), BrickFallback2D, LazyBrickScene, PracticeRace, BrickIcon, Stars, HowToPlay, Header, Logo
client/src/lib/            identity.ts (player + creator tokens), keyVault.ts (key backup format), image.ts (downsample), resultCard.ts (PNG/share/QR), exportBuild.ts (CSV), trpc.ts
server/routers.ts          tRPC procedures: sets (create/remix/revise/lock), rooms, runs
server/brick/              templates.ts, image.ts, build.ts, revision.ts, scoring.ts,
                           brandFilter.ts, seed.ts
server/store*.ts           BrickStore interface; Drizzle/MySQL adapter; JSON-file fallback
server/roomEvents.ts       In-memory SSE subscriber map and room broadcast helper
drizzle/schema.ts          users, brick_sets, rooms, room_members, runs
shared/brick.ts            palette, BrickSetData schema, step builder, stars, tray options
```

Data flow: the client sends either a prompt or a 24×24 hex grid. The server generates `BrickSetData` (bricks, steps, parts, grid, baseplate), validates it with `assertValidSetData`, and stores it as JSON alongside the set metadata. Races are scored from `RunEvent[]` (`step`, `t`, `misses`) and stored with the final time, stars and mode.

Extension points for follow-up work:

| Future capability | Where to start |
| --- | --- |
| Real AI generation | Swap `generateFromPrompt` / `generateFromImage` in `server/brick/build.ts` for a provider adapter returning the same `BrickSetData`. Keep `finalizeSet` and schema validation. |
| Public sharing + moderation | Add a `sets.publish` mutation that runs `brandHeavyFilter` and refuses when `allowed === false`; only then expose a public read endpoint. Keep the existing private-by-default routes. |
| Physical brick export | Merge the 1×1 voxels into legal brick sizes, add stability checks, and emit LDraw/CSV from `data.bricks` + `data.steps`. |
| Real accounts | Replace localStorage identity and bearer tokens with server sessions/OAuth; migrate `ownerTokenHash` to ownership records. |
| Cheat resistance | Move step timing server-side, add signed run tickets and rate limits. |
| Live rooms | Add room expiry and SSE/WebSocket updates to replace the five-second poll and in-memory presence map. |

## Tests

`pnpm test` covers the documented star thresholds, clean-step counting, run validation, leaderboard ordering and tiebreaks, brick-set schema checks, deterministic generation, quick/standard/detailed step budgets, adaptive 24×24 image mosaics (pace sizing, perceptual palette, speckle cleanup and selective relief), revision behaviours (recolour, taller, mirror, simplify, fallback), creator-key backup parsing/merging, and the brand-filter stub. `pnpm check` and `pnpm build` are the type and production build gates.

## Licence and attribution

This is an independent fan project. Brick names and colours are generic descriptions; no official logos, minifigures, set numbers, or copyrighted assets are included. See the in-app help and footer for the same disclaimer.
