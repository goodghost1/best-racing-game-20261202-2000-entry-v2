[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/goodghost1/best-racing-game-20261202-2000-entry-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/goodghost1/best-racing-game-20261202-2000-entry-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Sunset Coast GP

A top-down 2D circuit racer for the make.fun best-racing-game bounty. Pure
vanilla JavaScript and Canvas — no libraries, no network, no build step.
Serve `game/` with any static server and open `game/index.html` in desktop
Chrome.

## The race

Eight drivers, three laps around a harbour circuit you can recognise from a
single screenshot: a marina straight along the water, a lighthouse hairpin,
a cliff-top run, palm esses and a west sweeper back to the line. You are the
sunset-orange #8 at the back of the grid.

- **Arcade handling with teeth** — brake early for the hairpin, carry speed
  through the sweeper, drift the esses to charge boost.
- **Drift and boost** — hard steering at speed breaks the rear loose, lays
  rubber and smoke, and fills the boost meter; glowing cyan pads on the
  straights feed it too. Spend a full meter with Space.
- **A field that stays close** — seven rivals with their own top speed,
  nerve and launch reaction, plus a wobble off the racing line, so the pack
  never strings out into a procession.
- **The full race weekend in the HUD** — position, lap, live standings with
  gaps, last and best lap times, speed, boost meter, minimap, start lights
  and a results board at the flag.

## Controls

Arrow keys or WASD to drive, Space for boost, R to restart. `?shot=` stages
a scene for screenshots (`cover`, `start`, `battle`, `finish`, with
`&seed=7`); without it, the game is yours to drive.

## Layout

- `game/index.html` — the page
- `game/src/main.js` — input, fixed 1/60 s loop, camera, skid and smoke
- `game/src/circuit.js` — the Catmull-Rom harbour loop, boost pads, scenery
- `game/src/driver.js` — car physics, drift, boost and the rival AI
- `game/src/grandprix.js` — lights, clock, standings, gaps, results
- `game/src/painter.js` — scenery, road, cars and the whole HUD
- `game/src/stage.js` — `?shot=` screenshot staging
- `game/src/seed.js` — mulberry32 seeded RNG and maths helpers
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes
  `dossier.json` with `vendor/makefun-game.ts`)
- `serve.ts` — tiny local static server (`node serve.ts`, port 8080)
- `shots.json` — the four screenshot scenes

## License

MIT — see `LICENSE`.
