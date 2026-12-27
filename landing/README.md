# Quarter landing page

The one-page marketing site. It is its own package and its own Worker (`quarter-landing`), so building or deploying it never touches the game at `quarterrun.com`.

## Run it

Needs Node 22.12 or newer. Run everything from this folder.

```sh
npm install
npm run dev      # http://localhost:5173
npm run lint
npm run build    # type-checks, builds, and prerenders into dist/
npm run preview  # serves dist/ at http://localhost:4173
```

## Deploy to Cloudflare Workers

```sh
npm run deploy   # npm run build && npx wrangler deploy
```

This also connects `about.quarterrun.com`, which is set under `routes` in `wrangler.jsonc`. To move the page, change it there, in `SITE_URL` in `src/config.ts`, and in the links to it in the game's `index.html`. Do not use `quarterrun.com` itself: that is the game.

To deploy on every push instead, connect this repository to the `quarter-landing` Worker in Workers Builds with root directory `landing`, build command `npm run build` and deploy command `npx wrangler deploy`. For Cloudflare Pages, use the same root and build command, with `dist` as the output folder.

## Where things are

```
src/config.ts       APP_URL (every play button), SITE_URL (canonical, social tags, sitemap), contact email
src/copy.ts         Game cards, feature tiles and FAQ text
src/index.css       The three palettes, as CSS variables
src/App.tsx         Page shell and the simpler sections
src/Hero.tsx        Hero window and arcade cabinet
src/GoalCard.tsx    The game's goal card and demo strip, for the game cards
src/AfterRun.tsx    Mock of the game's results screen
src/ShareDemo.tsx   Score card and Look Preview
src/demo.ts         Runs a game with its bot. Loaded only when a screen scrolls into view
src/pixels.tsx      Pixel font, icons and window chrome
src/clock.ts        Countdown, UTC clock and today's game
scripts/            Prerender step
public/             Icons, social image, and _headers (caching and content security policy)
```

The previews are the real games: `demo.ts` imports the simulations, renderers and bots from `../src`, on practice layouts only. A change to a game shows up here at the next build. This page needs nothing installed in the folder above.
