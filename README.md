# Tumbleworks — Physics Sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ayangg88/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ayangg88/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

A 2D physics sandbox that plays offline in a desktop browser from its own
files — vanilla JavaScript + Canvas 2D, no dependencies, no network requests.
Drop balls, stack crates, build bridges, fling wrecking balls, and set off
bombs under a dusk sky. The engine is written from scratch: SAT narrowphase,
sequential impulses with accumulated normal/friction impulses, restitution
bias, and 4 substeps per frame (dt = 1/240) so six-row pyramids actually
stand still.

## Play

Open `game/index.html` in a browser, or run `node serve.ts` and visit
http://localhost:8080/.

- **Click** to drop the selected tool. **Wheel** resizes the spawn.
- **Grab** (9) drags bodies with a spring — release fast to fling them.
- **Erase** (0) removes bodies. **Bomb** (8) detonates after 0.65 s.
- Keys **1–0** switch tools, **Space** pauses, **C** clears, **G** flips gravity.
- Six one-click scenes: Tower, Pyramid, Dominoes, Bridge, Avalanche, Pendulum.
- The gravity slider runs 0–2×, and the CHAOS meter tracks total kinetic
  energy live. Sounds are synthesized with WebAudio — no audio files.

## Tools

Ball, Superball, Crate, Plank, Wedge, Wrecker, Balloon, Bomb, Grab, Erase.

## Shots

Seeded frozen scenes live in `shots.json` (`?shot=start|play|end|chaos&seed=1`):
a pyramid at rest, dominoes mid-topple, a bridge holding its load under a
gold burst, and an avalanche mid-explosion.

## Build

`MAKEFUN_OUTPUT_DIR=out node main.ts` writes a deterministic dossier
(`out/dossier.json`, byte-identical across runs).

Referral code: `ye9vf8mj`
