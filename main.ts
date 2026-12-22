// Sunset Sprint Kart hand-in program (Node 22, standard library only).
// Writes the entry dossier to /output/entry.txt describing the game in game/.
import { mkdirSync, writeFileSync } from "node:fs";

const dossier = [
  "Sunset Sprint Kart",
  "",
  "A complete offline browser kart racer: you start last on a six-kart grid",
  "and fight through five laps of the Sunset Circuit against five AI rivals.",
  "",
  "How to play",
  "- Open game/index.html in any browser. No build step, no network needed.",
  "- Drive with WASD or the arrow keys.",
  "- Hold Shift while turning to drift; release to fire the drift boost.",
  "- Hit chevron boost pads for a burst of speed.",
  "- Grab floating item crates for a turbo or a banana peel, use with Space.",
  "- Grass slows you down, kerbs do not. P pauses, R restarts.",
  "",
  "Features",
  "- Spline-built circuit with kerbs, start checker, trees and a live minimap.",
  "- Arcade kart physics: acceleration, braking, reverse, off-road drag,",
  "  bumper-car collisions and spin-outs on banana peels.",
  "- AI rivals follow a racing line, brake for bends, use items, and",
  "  rubber-band gently so the pack stays close but beatable.",
  "- Countdown start, lap/position/time/item/speed HUD, and a final",
  "  standings board with finish times.",
  "",
  "Files",
  "- game/index.html, game/style.css: page shell and HUD.",
  "- game/track.js: circuit spline, geometry queries, scenery.",
  "- game/karts.js: racers, physics, AI, drift boost, lap tracking.",
  "- game/items.js: boost pads, item crates, banana peels.",
  "- game/main.js: race state, input, camera, minimap, game loop.",
  "",
].join("\n");

mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.txt", dossier, "utf8");
console.log("entry dossier written:", dossier.length, "chars");
