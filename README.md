# Nosto Uotilan Nosto Palvelu

*Ei se paina kuin pari tonnia.*

A browser advertising game for [Nostopalvelu Uotila Oy](https://www.nostouotila.fi/). The player drags cargo
with a telehandler, places it in the marked zone and works up from a green Merlo P25.6 to the newest Roto 50.35, green with gold trim and Christmas lights.
The game is in Finnish, runs entirely in the browser and needs no backend.

| Start | Gameplay | Chrome stage | Results |
| --- | --- | --- | --- |
| ![Start screen](docs/screenshots/start.jpg) | ![Gameplay](docs/screenshots/gameplay.jpg) | ![Newest machine](docs/screenshots/chrome.jpg) | ![Results](docs/screenshots/results.jpg) |

## Quick start

Requires Node.js 20.19 or newer.

```bash
npm install
npm run dev      # development server with hot reload
npm run build    # type-check and build the production version into dist/
npm test         # unit and simulation tests
```

Other scripts:

| Script | What it does |
| --- | --- |
| `npm run preview` | Serves the built `dist/` locally with Vite |
| `npm run test:e2e` | Browser tests against the built `dist/`, served from a `/peli/` subdirectory |
| `npm run typecheck` | TypeScript check only |

## Deploying

The build is a static site with relative paths (`base: './'`), so it works from the site root or from any
subdirectory without rebuilding.

1. Run `npm run build`.
2. Copy the contents of `dist/` to the web server, for example into `/peli/` so the game lives at
   `https://www.nostouotila.fi/peli/`.

There is nothing else to configure: no server code, no environment variables, no external requests. Fonts are
bundled, graphics are drawn on a canvas and sounds are synthesized in the browser. Serve the files with normal
caching; the JavaScript, CSS and font file names contain a content hash.

To check a build the same way it will be hosted:

```bash
npm run build
node scripts/serve-dist.mjs   # http://127.0.0.1:4173/peli/
```

## How the game works

- **One gesture.** Press the cargo, drag it to the zone, release. The boom follows the pointer with limited
  reach, speed and inertia, and the cargo swings on its slings.
- **Three screens.** Start (title, best score, `PELAA`), gameplay (score, time, lift number, three mistake
  indicators, machine name, pause, sound, dialogue) and results (score, lifts, highest machine, evaluation,
  `Call a Pro? nostouotila.fi` (links to https://www.nostouotila.fi/), `Play again`).
- **Round.** Starts with 1 minute. Each successful lift adds time, and each failure takes time away: a
  small bump costs 2 s, a spectacular crash (a heavy load flung far or smashed into a wall at speed) up to 15 s. A round ends when time runs out, after three
  serious mistakes (cargo destroyed or lost), or at the 15-minute cap. Cargo that lands outside the zone can be
  picked up again.
- **Machines.** Every fourth successful lift upgrades the machine: Merlo P25.6, Panoramic 40.17, Roto 40.17
  (green), Roto 50.26 (pink), Roto 50.30 (pink), Roto 50.35 (green with gold trim and Christmas lights). Each machine has its own
  environment, cargo set, wind and precision requirements.
- **Breakable equipment.** Driving too fast with a load, letting it swing wildly or dragging it against an
  obstacle strains the boom. A health bar above the machine shows its condition and flashes red under strain, the boom groans and glows red as a
  warning, and when it reaches zero the boom snaps and the round ends with a "Kone hajosi" results screen. Each
  new machine arrives undamaged, and every successful lift repairs a little. Cargo carried into buildings or
  obstacles takes damage at lower speeds than cargo set down, and breaks if hit hard enough.
- **Site hazards.** From the third lift on, construction workers wander around the drop site (more of them on
  later machines). Cargo that approaches slowly makes them step aside; cargo swung into them knocks them over
  (slapstick, helmet on), costs time and resets the combo. From the fifth lift on, camera drones fly in from the right,
  more often on later machines. A yellow badge at the screen edge warns of one coming. A drone that hits the
  boom damages the crane. Tuning: `src/game/hazards.ts`.
- **Bonus level.** Once per round, after the sixth successful lift, the foreman is cold. Lift the sweater onto
  him within 30 seconds: he says it tickles and the round gets +500 € and +10 s. The round clock stops during
  the bonus, and missing it costs nothing.
- **Santa level.** Once per round, after the tenth successful lift, Santa's reindeer are on strike. Lift Santa
  in his sledge onto a house roof within 40 seconds: he waves, says "Hohohoo!" and the round gets +1 000 € and
  +15 s. The round clock stops during the level, and missing or breaking the sledge costs no helmet.
- **Scoring.** 100 € per lift, +50 € for a perfect placement, up to +200 € for difficulty, multiplied by a combo
  of up to 5×. Breaking scenery costs at least 100 €.
- **Records.** Best score, longest streak, highest machine and the mute setting are stored in LocalStorage under
  the key `nostouotila.peli.v1`.

The physics is a game simplification. It is not operating guidance for real lifting work.

## Project structure

```
index.html            Markup for the three screens and the HUD
src/main.ts           Game loop, input, pause and visibility handling, screen flow
src/styles.css        Overlay UI styles and bundled font faces
src/game/             Game logic with no DOM dependency
  machines.ts           The six machines: reach, capacity, speed
  cargo.ts              41 cargo types
  jobs.ts               Procedural lift generator and reachability validation
  sim.ts                Fixed-step simulation (Matter.js): boom, slings, damage, round flow
  round.ts              Scoring, combo, time and end conditions
  dialogue.ts           Finnish dialogue lines with cooldowns
  storage.ts            LocalStorage records and settings
  bot.ts                Autopilot used for the start screen demo and the tests
src/render/           Canvas drawing: machines, cargo, environments, effects, camera
src/audio/audio.ts    Web Audio synthesis (engine, hydraulics, impacts, music)
src/ui/               HUD and screen updates
tests/                Vitest unit and simulation tests
scripts/e2e.mjs       Browser tests (Playwright)
scripts/serve-dist.mjs  Static server for dist/ under /peli/
```

## Testing

`npm test` runs the Vitest suite in Node:

- scoring, combo, time bonus, end conditions and the 15-minute cap
- machine progression every three lifts
- job generation: thousands of generated lifts validated as reachable, scripted first lifts, determinism
- content checks: at least 30 cargo types with artwork, six environments, at least 80 dialogue lines, cooldowns
- LocalStorage persistence, including missing, corrupt and throwing storage
- full simulation runs driven by the autopilot: every cargo type can be placed, fragile cargo breaks when
  dropped, misplaced cargo can be retried, interrupted touches do not drop the load, pause, time-out, restart

`npm run test:e2e` drives the production build in Chromium at six viewport sizes (desktop, small laptop, tablet
portrait, phone portrait, small phone, phone landscape) with real mouse and touch events. It performs real drag
lifts, visits all six machines, checks pause and hidden-tab behaviour, the results screen labels and links,
record persistence, that nothing is loaded from another origin and that the page never scrolls. Screenshots are
written to `e2e-shots/`.

Playwright is not a dependency of this project. The script uses a Playwright installation already on the machine
(`npm i -g playwright && npx playwright install chromium`), or the path in `PLAYWRIGHT_PATH`.

## Debugging

Add `?debug` to the URL to expose `window.__game` in the console:

```js
__game.jump(5)         // jump to the newest machine (Roto 50.35)
__game.sim.debugStartBonus()  // start the sweater bonus level now
__game.autoplay(true)  // let the autopilot play
__game.sim             // simulation state
```

## Online version

`.github/workflows/pages.yml` builds the game on every push to `main` or the development branch and publishes
`dist/` to the `gh-pages` branch. GitHub Pages serves it at https://lauwri.github.io/nostouotila/ once
Settings → Pages is set to deploy from the `gh-pages` branch, root folder.

## Tuning

- Machine reach, capacity and speed: `src/game/machines.ts`
- Placement tolerance, assist and wind per machine: `SLACK`, `ASSIST` and `windFor` in `src/game/jobs.ts`
- Round length, scoring, time bonus and failure time penalties: `src/game/round.ts` (spectacle is scored in `timePenalty` callers in `src/game/sim.ts`)
- Crane strain thresholds and bonus level timing: constants at the top of `src/game/sim.ts`
- Cargo mass, fragility and wind sensitivity: `src/game/cargo.ts`
- Dialogue lines: `src/game/dialogue.ts`; results evaluations: `src/ui/evaluations.ts`

## Assets and licences

- All graphics are drawn in code. The company name appears as plain text; the game contains no company logo.
- The Merlo model names are used as machine labels. The machine artwork is original and stylized.
- Font: [Barlow Condensed](https://github.com/jpt/barlow), SIL Open Font License 1.1, bundled from
  `@fontsource/barlow-condensed`. The licence text ships with the build at `licenses/Barlow-Condensed-OFL.txt`.
- Physics: [Matter.js](https://brm.io/matter-js/), MIT licence.

## Sponsor ad (temporary)

The fence banners on the work sites carry a background GreenCrate.fi ad ("It could be your logo.") for the length of the contract. The machines and the site sign keep the Nostopalvelu Uotila logo. To remove the ad, set `SPONSOR = null` in `src/render/sponsor.ts`; the banners then show NOSTOPALVELU UOTILA again.
