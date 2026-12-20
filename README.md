# waterline-flight-game

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/zicodrovic-sketch/waterline-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/zicodrovic-sketch/waterline-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**WATERLINE — 12 Fires, 4 Lakes, One Scoop Run.** Fly "Pelican 9", an
orange-and-white amphibious water bomber, over a pine valley with twelve
wildfires burning. Skim any of the four lakes low and slow to scoop the tank
full (spray streaming off the hull), climb to a smoke column, and drop the
water on the flames. Thread the smoke rings for bonuses, mind fuel, hull,
fire heat, treetops, wind and stall — then splash down on a lake or the home
strip for your grade, S to C.

A complete flight game in plain HTML5 canvas: chase view over lakes, forest
and burnt ground, lit instruments (compass tape, ALT / SPD / HDG / VSI,
attitude ball, minimap, and a giant water-tank meter), synthesized WebAudio
sound, menu / pause / crash / grade screens, and zero network requests.

Controls: ↑ ↓ pitch · ← → (or A/D) bank · W/S throttle · SPACE drop ·
P pause · M mute · C camera · R restart · mouse drag steers, click drops.

## Run it

```sh
python3 -m http.server -d game 8080
# then open http://localhost:8080 in desktop Chrome
```

Hand-in program (Node 22): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

Entered in the make.fun bounty
[Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
