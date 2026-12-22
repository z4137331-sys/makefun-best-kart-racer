# Sunset Sprint Kart

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/z4137331-sys/makefun-best-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/z4137331-sys/makefun-best-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

A complete offline browser kart racer. You start last on a six-kart grid and
fight through five laps of the Sunset Circuit against five AI rivals —
Mango, Pico, Vela, Bram and Nox — who brake for bends, grab items and do
not give up places for free.

## How to play

Open `game/index.html` in any browser. No build step, no network needed.

- **Drive:** WASD or arrow keys
- **Drift:** hold Shift while turning, release to fire the drift boost
- **Item:** Space — turbo rocket or banana peel from the floating crates
- **Boost pads:** chevron strips on corner exits give a burst of speed
- **Pause:** P · **Restart:** R

Grass slows you down; kerbs don't. The HUD tracks position, lap, time,
held item and speed, and a minimap shows the whole pack. Finish the five
laps to see the final standings board with everyone's times.

## Under the hood

- `game/track.js` — Catmull-Rom circuit spline, nearest-point and
  arc-length queries, kerbs, checker start line, trees.
- `game/karts.js` — arcade physics, AI racing line with rubber-banding,
  drift charge, lap/progress tracking, kart rendering.
- `game/items.js` — boost pads, item crates (trailing racers roll turbos
  more often), banana peel hazards.
- `game/main.js` — countdown/racing/finished state machine, keyboard
  input, lead camera, sunset vignette, minimap, HUD, game loop.
- `main.ts` — hand-in program that writes the entry dossier to
  `/output/entry.txt`.
