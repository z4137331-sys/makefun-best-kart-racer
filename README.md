# Turbo Tumble Kart

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/z4137331-sys/makefun-best-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/z4137331-sys/makefun-best-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A tiny, complete kart racer that runs offline in a desktop browser from static files.
Six karts on the grid, three laps, item crates on the racing line, banana peels, shields,
drift boosts, a muddy infield shortcut, and a finish line you can cross first.

## Play it

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
node serve.ts
# then open http://localhost:8080
```

- Drive: arrow keys or W A S D; hold the mouse on the track to steer toward the pointer
- Drift: hold Shift through a bend, release into a boost
- Item: Space (boost, banana peel or shield from the glowing crates)
- Restart: R

Grass slows you right down; the mud shortcut across the infield is shorter but draggy,
so it only pays off with a boost — a comeback route when you are behind. Lap counting
follows the circuit spline, so cutting across the infield never fakes a lap.

## Layout

- `game/index.html` + `game/style.css` — page, HUD and controls
- `game/track.js` — the circuit spline and all track drawing
- `game/karts.js` — racers, driving physics, AI, drift, laps and standings
- `game/items.js` — pickup crates, banana peels, shields and item effects
- `game/main.js` — race state, input, HUD, countdown, finish and sound
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (grid, mid-race, boost, finish)

No build step, no network requests, no dependencies. MIT licensed.
