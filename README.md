# Senja Sprint

[![competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Albertard/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Albertard/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

A sunset top-down racing game for the [best-racing-game](https://make.fun/bounty/best-racing-game-20261202-2000)
bounty on make.fun. Race 3 laps around the Senja Circuit against five
rivals, with a countdown start, drifting, skid marks, dust, a live
minimap and a full results table at the finish.

## Play

Open `game/index.html` in a desktop browser, or serve the `game/`
folder with any static server — no build step, no network requests,
no libraries. For local development:

```sh
node serve.ts
# open http://localhost:8080/
```

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake / reverse |
| A D / ← → | Steer |
| Space | Handbrake drift |
| R | Restart race |
| Esc / P | Pause |
| M | Mute |

Click **START RACE** or press Enter to begin. The mouse also works
on the menu buttons.

## The race

Six cars line up on the grid behind the chequered start/finish line.
The lights go 3-2-1-GO, then it is 3 laps of the Senja Circuit: a
fast back straight, a hairpin, a kink and a tight final corner. Seven
checkpoints per lap stop corner-cutting — a lap only counts when every
gate is passed in order. Grass slows you down, walls bounce you back,
and the rivals rubber-band just enough to keep the field close to the
flag.

The HUD shows the lap counter, your live position, race time, best
lap, a speed readout in km/h, the standings and a minimap with every
car on it. Engine sound is synthesised live with WebAudio — no audio
files.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | Page and canvas |
| `game/src/config.js` | Tuning numbers and track layout |
| `game/src/random.js` | Seeded RNG (mulberry32) |
| `game/src/input.js` | Keyboard and mouse |
| `game/src/audio.js` | Synthesised WebAudio sound |
| `game/src/world.js` | Circuit, cars, AI, laps, particles |
| `game/src/render.js` | All canvas drawing, HUD and screens |
| `game/src/shots.js` | Deterministic screenshot scenes |
| `game/src/main.js` | Frame loop and menu flow |
| `main.ts` | Entry program: copies `game/` + `screenshots/` and writes `dossier.json` |
| `serve.ts` | Static dev server on localhost:8080 |
| `shots.json` | Screenshot scenes for the three renders |

## License

MIT — see [LICENSE](LICENSE).
