[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-gc22/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-gc22/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Skyfall Isles

A voxel sandbox where the ground keeps changing its mind about which way is down.

*(Rebuilt round-2 version.)*

## What it is

Skyfall Isles is a small, self-contained voxel world made of raw WebGL — no engine, no libraries, no build step. Three islands drift in open sky:

- **Emberfall** — warm rock, the gentlest place to learn the controls.
- **Crown** — high and narrow, with long drops on every side.
- **Hollow** — the topsy one, hanging upside down overhead.

## The gravity flip

Every **30 seconds** gravity inverts. The HUD counts down, the screen flashes, a low tone swells, and then the sky is the floor: you fall *upward* and land on the underside of the inverted isle. Step off an edge and you drift back down to whatever is beneath you now. Six star shards are scattered across the world, two per island — and Hollow's pair can only be touched while you are flipped.

## Playing

Mine blocks, place blocks, build outward, and collect all six shards to win. Step out onto the rim of an island while building and the block under you starts to crumble about a second later, so a jetty you over-extend becomes a shortcut downward. Fall out of the world and the run ends — press `R` to restart.

- `WASD` move, mouse to look
- Left click: break a block · Right click: place one
- `1`–`4` or the wheel: pick from four block types in the hotbar
- `V`: switch between first and third person
- `R`: restart after losing

## Running it

```
node serve.ts
```

Then open <http://localhost:8080>. The `game/` folder is plain static files; you can also serve it with any static file server.

Optional URL parameters stage specific scenes for screenshots: `?shot=start|play|build|end&seed=N`.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
