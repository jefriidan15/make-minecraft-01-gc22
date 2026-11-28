[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-gc22/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jefriidan15/make-minecraft-01-gc22/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Skyfall Isles

Skyfall Isles is a gravity-flip voxel sandbox rendered in the browser. Every block you see was built to be dug out from underneath you.

## What you're playing

Three islands drift in the void: **Hollow**, **Emberfall**, and **Crown**. You begin standing on one of them, and for thirty seconds it behaves like ordinary ground. Then the world turns over. Gravity inverts, "down" becomes "up", and you fall — upward — until you land on the underside of the island above.

That inverted surface is a real place, not scenery. It has its own terrain, its own ore, and its own ways to kill you. Hollow's second star shard only exists in that flipped state, so the flip isn't a nuisance to survive. It's a schedule you have to work with.

## Rules

- **Mine and place blocks.** Carve tunnels, build bridges between isles, patch the hole you just fell through.
- **Collect six star shards** — two per island. Hollow's pair is split: one is reachable normally, the other only while gravity is flipped.
- **Don't run out of world.** Step off the edge during a flip and there is nothing below to catch you.
- **R restarts.** Immediately. No confirm dialog, no loading screen.

## Running it

```bash
node serve.ts
```

Then open [http://localhost:8080](http://localhost:8080).

No build step, no dependencies to install beyond a working Node runtime — the server serves the game straight from source.

## Note on this version

This is the rebuilt round-2 version: the game logic and rendering were authored in one session, and this README was written fresh in a later one. The code is unchanged from the committed build.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
