# Tumbleworks — Physics Sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ayangg88/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ayangg88/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

**Tumbleworks** is a physics sandbox game: stack crates into wobbly towers, roll a wrecking ball through them, build a plank bridge over three pillars and watch it hold, or drop a bomb and enjoy the chaos. A custom impulse-based rigid-body engine (circles, boxes, triangles, friction, restitution, buoyancy) drives it all, with particles, synthesized impact sounds, and a live chaos meter.

Play it: open `game/index.html` in a desktop browser, or run `node serve.ts` and visit http://localhost:8080.

## How to play

- **Click empty space** to drop the selected piece; **drag any body** to grab it and **fling** it. Scroll to resize the piece you spawn.
- **Tools (keys 0–9):** Ball, Superball, Crate, Plank, Wedge, Wrecker (heavy iron ball), Balloon (floats up), Bomb (detonates), Grab, Erase.
- **Presets:** Tower, Pyramid, Dominoes, Bridge, Avalanche, Wrecker.
- **Gravity slider, Flip, Shake, Pause, Clear.** Space pauses, C clears, G flips gravity.
- Score: settle bodies, keep structures standing, and watch the chaos meter.

## How it was built

- Vanilla JavaScript + Canvas 2D, no dependencies. The physics engine (`game/src/physics.js`) is a from-scratch sequential-impulse solver: SAT collision for circles/boxes/polygons, accumulated normal + friction impulses, 4 substeps per frame so tall stacks stay stable.
- Screenshots are real renders of the game (`?shot=start|play|end|chaos&seed=1` deterministic scenes).
- `main.ts` writes `game/`, `screenshots/` and `dossier.json` to the output directory, byte-for-byte deterministic across runs.

## Entry

- Competition: [Make the best physics sandbox game](https://make.fun/c/best-physics-sandbox-game-20261129-0300) — $100 shared by the top 50.
- Built by [@ayangg88](https://github.com/ayangg88) for [make.fun](https://make.fun).
- Referral: `ye9vf8mj`
