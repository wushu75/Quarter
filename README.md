# Quarter

The Wordle ritual applied to classic 1990s micro-arcade runs. Every day at midnight UTC, every player worldwide gets the exact same physics-seeded 90-second arcade level.

- **Downhill** (Mon, Thu, Sun): ski past 2,000m. The Yeti joins you at 1,500m.
- **Slice** (Tue, Sat): wall off 75% of the board from the bouncing orbs. Tuesdays have 3 or 4 orbs, Saturdays have 5.
- **Bumper** (Wed, Fri): beat the day's pinball target score.

Players get three Quarters (tries) a day. There is no login, no backend, and no image or audio files: sprites, the pixel font and every sound are generated in code.

## Run it

Needs Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # unit, determinism and balance tests
npm run lint
npm run build      # type-checks, then writes dist/
npm run preview    # serves dist/ at http://localhost:4173
```

To test on a phone, run `npm run dev -- --host` and open the network address. Clipboard, sharing and clip sharing need HTTPS, so test those on a deployed copy. Deployed copies always put `quarterrun.com` in share links; only local builds link to themselves.

To try any date or game, open Settings, turn on **Quarter Club Preview**, then use **Archive** on the home screen. Clearing site data gives you your three Quarters back.

## Deploy to Cloudflare Workers

The build is a folder of static files, so the Worker needs no script:

```sh
npm run build
npx wrangler deploy
```

The Worker's name and settings are in `wrangler.jsonc`. The repository is also connected to Workers Builds, which builds each push.

Then add `quarterrun.com` under the Worker's Domains. `public/_headers` sets caching and a strict content security policy. To count visits, follow the Cloudflare Web Analytics comment in `index.html`.

Quarter #001 is launch day, 23 December 2026 (UTC). It is set by `EPOCH_DATE` in `src/engine/prng.ts`; changing it after launch renumbers every puzzle.

## Search engines

`quarterrun.com` is the main address, and the one to share. `about.quarterrun.com` is a different page, so each has its own canonical tag, `robots.txt` and `sitemap.xml`; neither points its canonical at the other. The structured data in each `index.html` ties them together: the game describes itself, and the landing page says it is about that game.

The game serves its home page for unknown addresses, so a missing file looks like a page. Keep `robots.txt` and `sitemap.xml` in `public/`.

## How it fits together

```
src/engine/   Seeding, 60 Hz loop, input, ghosts, storage, clip recorder, skins. No React.
src/audio/    Web Audio synth
src/games/    One folder per game: sim (physics), render, bot (demo screen and tests), index
src/ui/       React shell: cabinet, HUD frame, modals, share sheet, Creator Mode
tests/        Vitest
landing/      Marketing page: a separate package and Worker, see landing/README.md
```

- `session.ts` runs one game from coin drop to freeze-frame. React mounts it and gets a result back; nothing per-frame goes through React state.
- A game is a pure simulation, stepped with one `InputFrame` per tick. The same seed and inputs always give the same run. Simulations use `dmath.ts` in place of `Math.sin` and `Math.cos`, which can differ between browsers.
- First-time help is tracked in the save's `seen` field. `needsBrief` shows each game's goal card once, with the clock stopped until the first input or four seconds. `showsHowItWorks` shows the explainer after the first finished run. To see both again, clear site data.
- Changing a course generator, the seed format or the order of random draws changes every level, past and future. After launch, treat those as breaking changes.
- A ghost link holds the friend's path at 15 Hz, range-coded into roughly 1 to 2.5 KB of URL. Links are checksummed, and damaged ones are rejected.
- The day's tries live in `localStorage`, so they are an honour system. A shared score could be forged too. Real leaderboards would need a server.
