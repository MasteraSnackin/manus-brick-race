# Manus Brick Race — competition submission

## Form-ready answers

**Game name:** Manus Brick Race

**What are we playing?** A friends-only photo-to-brick racing game: turn any picture into a build, revise it by chat, then race friends to snap it together.

**Project description:** Manus Brick Race is a browser game about turning a picture into a brick build and racing friends to assemble it. A creator uploads a photo (or describes an idea), picks a pace, and the studio turns it into a deterministic brick set: a 3D model, a parts list, and step-by-step instructions. They can revise the design in plain language — “more red”, “taller”, “simpler”, “rainbow” — then lock it and create a private room. Friends join with a link or six-character code, pick a name, practice the two-tap rhythm, and race the clock. Players pick the matching part card, place the bricks, and earn accuracy stars for clean steps; the finish card shows time, stars, and room standings. Players can re-race solo against a ghost of their best run, remix the set, export parts as CSV, or share a result card. The goal is to make the creation and sharing of a physical-toy-style build as quick as sending a photo, and to turn that build into a low-pressure social challenge.

**What's its purpose? Why does it matter?** Most creative tools stop at generation; most party games start with a pre-made asset. Brick Race connects the two: it gives a group a personal, buildable object and a shared activity around it. It matters because it makes user-generated 3D content tangible and social without requiring accounts, a public gallery, or a physical kit. The friends-only room model keeps uploads private to the creator and invited players. The photo pipeline samples a 24×24 grid, area-averages it to an adaptive 8×8, 10×10, or 12×12 mosaic, matches colours in CIE Lab space, cleans orphan speckles, and adds a selective bas-relief so small photos read in bricks.

**Who is it for? Who will play and benefit?** Friends and families, casual builders, game-night groups, classrooms and clubs, and game jam judges. Creators get a quick personalized build; players get a two-minute competition; hosts get a private room with a live leaderboard. No account or public posting is required.

**Public GitHub repository:** https://github.com/MasteraSnackin/manus-brick-race

**Playable deployment:** https://brickrace-ha6q5r6i.manus.space

**Built with:** Manus, Mirelo

**Public demo video:** https://files.manuscdn.com/user_upload_by_module/session_file/310419663032168299/zqZiEAKAbUtkgWrz.mp4

## Notes for the submission reviewer

- The deployment is a working full-stack app: the home page, photo upload, studio, chat revisions, lock flow, invite rooms, races, finish cards, and room leaderboards all run against the deployed server.
- The demo video is a 72-second narrated walkthrough of the full creator → invite → friend race loop.
- The app is an independent fan project, not affiliated with or endorsed by the LEGO Group. All builds are original digital voxel models.
- “Mirelo” is listed because the submission form asks for the Manus/Mirelo partner tags. The application itself is built and hosted with Manus and does not ship a Mirelo runtime dependency.

## Technical summary

React 19 + Vite 7 + Tailwind 4 + shadcn/Radix on the client; Express + tRPC v11 + Drizzle/MySQL on the server; three.js 0.180.0 for the 3D stage. The app falls back to a JSON store when `DATABASE_URL` is not set, so the demo works with zero external services. Tests: `pnpm check`, `pnpm test` (39 passing), `pnpm build`.
