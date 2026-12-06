# Manus Brick Race — TODO

## 1. Foundation, design system and data layer
- [x] React/Vite client + Express/tRPC server compile; Tailwind theme, self-hosted Fredoka/DM Sans, stud-grid background, brick button/chip styles, logo/favicon.
- [x] Drizzle schema for `brick_sets`, `rooms`, `room_members`, `runs`; generated migration applies to the managed database.
- [x] Repository interface with Drizzle/MySQL adapter and JSON-file fallback so `pnpm dev` works locally without external services; demo data seeds idempotently.
- [x] `manus-routes.json`, robots/noindex, `app.config.ts` logoUrl, `.env.example`.

## 2. Capture → Generate
- [x] Creator can upload an image (drag/drop or picker; jpg/png/webp; ≤8 MB) or enter a short text prompt, without leaving the app.
- [x] Server generates a brick set with title, parts list, 8–16 ordered build steps and 3D preview data; deterministic procedural brickifier (image color grid → stud mosaic; prompt keywords → template library) works with no AI keys.
- [x] Failed upload (wrong type/size/read error) and generation failure show an inline error with retry; generate button shows progress and blocks duplicate submits.
- [x] Optional AI: none required; stub is clearly documented.

## 3. Studio — preview, revise, lock
- [x] 3D view shows assembled-so-far with step scrubber; current step highlight; step indicator (e.g. 3/12); parts list by color with counts; baseplate.
- [x] Chat revise works at least once: creator sends an instruction, server applies a deterministic change (color, height, size, simplify/detail, symmetry, base, brightness), returns an assistant reply, and updates 3D/parts/steps live.
- [x] Lock set after revision; locked sets cannot be revised; status shown as Draft/Locked.
- [x] Creator can see their sets after reload via per-set creator keys (auth stub), and can copy a creator key to reopen on another browser/profile.

## 4. Race, scoring, stars and Journey
- [x] Player flow: Open invite → Name → Race → See leaderboard.
- [x] Race mode: 3-2-1 countdown, running timer, step indicator, live accuracy stars, part tray with one correct color+size and three distractors; wrong pick adds a miss; correct pick highlights current-step ghost; clicking/tapping a ghost brick (or “Place part”) snaps the whole step in with animation.
- [x] 3D view shows assembled-so-far, current piece highlight, step indicator, timer and stars; finish awards 1–3 accuracy stars and records finish time + misses.
- [x] Optional calm Journey-style completion toggle: no visible timer pressure, soft completion overlay, no confetti; Journey runs are saved but do not rank on the race leaderboard.
- [x] Finish overlay: stars, time, misses, personal best, race again, view leaderboard, copy invite; failed score save shows retry without losing the result.
- [x] Mobile-usable race (invite → name → short set playable); desktop primary for building.

## 5. Ghost re-race
- [x] After at least one finished race, solo re-race shows a translucent ghost of the player's best prior run appearing at the same step times, plus a ghost-time delta; no ghost on the first run or in Journey mode.

## 6. Rooms, invites and friends leaderboard
- [x] Creator creates an invite link/code for a locked set; the invite token authorizes room access without making the set world-readable.
- [x] Second player (or second browser/profile) joins by name, races, and both see a leaderboard with time + stars; per-player best is persisted for that room/set and sorted by time.
- [x] Room page shows set summary, members, invite copy, race CTA; invalid invite shows a clear error with retry/home; leaderboard refreshes without leaving the app.

## 7. IP guardrails and privacy
- [x] Uploads and sets are private to creator + invited room members; no public listing/scrape endpoint; only demo sets are public.
- [x] `brandHeavyFilter` stub logs warnings for brand-heavy prompts and is documented as the future public-share blocking hook.
- [x] UI copy does not claim official LEGO licensing; README documents privacy + IP guardrails, digital-only, friends-only scope.

## 8. Demo, docs, tests and delivery
- [x] At least one prebuilt locked demo set (plus demo room) so reviewers can race without uploading; demo path works with generation stubbed and no AI keys.
- [x] README: what Manus Brick Race is, how to run, how to play (creator + friend invite), scoring formula (time + accuracy stars), scope notes, known stubs (AI generator, brand filter, auth), in-app help/first-run tip overlay.
- [x] Tests for scoring math, brick-set schema validation, revision engine, image brickifier and brand filter; `pnpm check`, `pnpm test`, `pnpm build` pass.
- [x] Architecture documented for follow-up real generation, public share filters, physical export — without building those now.
- [x] Checkpoint saved to origin/main and preview verified.

## Success check
A creator uploads an image, locks a generated set after chat revise, races it with accuracy stars, invites a friend into a room, and both see scores — all digitally, friends-only, with LEGO-compatible brick vocabulary and no claim of official LEGO license.
