# Solstice Canyon Runner — golden-hour supply flying

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Robekk/solstice-canyon-runner/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Robekk/solstice-canyon-runner/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

An entry in make.fun's [Make the best flight game](https://make.fun/bounty/best-flight-game-20261220-1200)
bounty. You fly a vermilion-and-ochre biplane on supply runs through a
red-rock canyon at golden hour: strata mesas, a teal river, an adobe
village and a mesa-top strip, all generated from a seed. Static files
only — open `game/index.html` in a desktop browser, or serve it
locally with `node serve.ts` and visit http://localhost:8080.

## Fly

- **Pitch** ↑/↓ · **Bank** ←/→ · mouse steers too
- **Throttle** W/S or Shift/Ctrl
- **Space** drop crate (Village Drop) / brake on the ground
- **C** cockpit/chase · **P/Esc** pause · **R** restart · **M** mute ·
  **H** help · **1/2/3/0** pick a mission

## Missions

1. **Ring Run** — thread 6 amber rings down the canyon, then land back
   on the mesa strip. Centre hits pay bonus.
2. **Village Drop** — parachute two supply crates onto the village
   pads. Closer is worth more; wind drifts the canopy.
3. **Golden Dash** — 4 rings on 42% fuel as the light dies. Thermals
   off the sunlit benches are free height; full throttle overheats
   the engine.
4. **Free Flight** — no clock, no cargo. Explore the canyon, ride
   thermals, dodge the dust devils.

Every mission ends with a scored landing: PAPI glidepath, sink rate,
centreline and touchdown zone all count. Stall buffet, engine
temperature, fuel burn and a variometer keep the flying honest.

## Build

`node main.ts` (with `MAKEFUN_OUTPUT_DIR` set outside the grader)
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` via the kit library in `vendor/makefun-game.ts`. The
game itself is plain ES modules on a 2D canvas — no build step, no
network calls.

## License

MIT — see `LICENSE`.
