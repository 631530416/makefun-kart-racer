# Lantern Lagoon Kart

<!-- TODO before submitting via GitHub: replace {owner}/{repo} below with the
     real repository, set the repo About website to make.fun and topic to
     makefun, and remove this comment. A source-bundle entry does not need
     the badges, but they do no harm once filled in. -->

[![make.fun competition](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/{owner}/{repo}/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/{owner}/{repo}/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original 8-kart racer that runs offline in a desktop browser from static
files. Race seven rivals around a lantern-lit lagoon (or a moonlit ridge),
drift corners to charge a turbo, grab glowing item boxes, take the dirt
shortcut if you dare, and cross the finish first.

## Play

```sh
node serve.ts          # then open http://localhost:8080
```

No build step and no network: `game/index.html` plus the ES modules under
`game/src/` are the whole game. Sound is synthesised with WebAudio.

## Controls

| Input | Action |
| --- | --- |
| WASD / arrow keys | Drive |
| Shift (while steering) | Drift — release for a turbo, longer drift = mega turbo |
| Space / E, or click the item slot | Use item |
| Hold mouse | Steer toward the pointer (and accelerate) |
| R | Respawn on the racing line |
| P / Esc | Pause |
| M | Mute |

Tap the throttle right on **GO** for a rocket start; holding it through the
count-in spins your wheels.

## The race

- **Two circuits** — Lantern Lagoon (wide sunset sweepers) and Moonmelon
  Ridge (tight night corners), each with a lantern-marked dirt shortcut,
  boost pads and five item-box rows.
- **Eight karts on a grid**, 2/3/5 laps, live position, lap counter,
  minimap, standings, race clock and best lap.
- **Five original items**, weighted so trailing karts get the comeback
  tools: Turbo Pepper, Seeker Bubble, Jelly Peel, Bubble Shield and the
  Comet Lantern.
- **Rivals with habits** — personal racing lines, corner braking, drifting,
  shortcut attempts, timed item use and mild rubber-banding. Three
  difficulty levels.
- Drift sparks change colour by charge tier, hits spin you exactly once,
  shields pop visibly, and the finish drops confetti over the podium.

## Layout

```
main.ts                 hand-in program: copies game/ + screenshots/, writes dossier.json
serve.ts                tiny local static server for play-testing
vendor/makefun-game.ts  the kit's dossier library, unchanged
game/index.html         the page
game/src/config.js      racers, tracks, items, tuning
game/src/track.js       spline centreline, surfaces, grid, scenery
game/src/kart.js        driving feel: drift, boost, spin-outs, contact
game/src/ai.js          rival drivers
game/src/items.js       item boxes, roulette, projectiles, traps, pads
game/src/audio.js       synthesised engine, music and cues
game/src/input.js       keyboard and mouse
game/src/render.js      world, karts, HUD, menu
game/src/main.js        race state machine
game/src/shots.js       deterministic screenshot staging (?shot=race|grid|items|finish)
screenshots/            4 screenshots, first by name is the cover
shots.json              which staged scene each screenshot captures
```

## Verify the hand-in locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `out/game/`, `out/screenshots/` and `out/dossier.json` exactly
as the grader produces them.

## License

MIT — see `LICENSE`.
