# Snowdeth/lumenfall

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/Snowdeth/lumenfall/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/Snowdeth/lumenfall/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

Voxel sandbox in a cave where gravity pulls **up**: you fall to the ceiling and walk hanging from it.
Mine stone overhead, place blocks to cross the dark, and carry twelve light seeds out of the deepest rooms.

Built with Freebuff for make.fun's *Make Minecraft (with a twist!)* bounty.

## Play

```sh
node serve.ts
```

Controls: WASD to walk, Space to dive down, Shift to descend, left click to mine, right click to place,
Esc for the menu. Three falls and the run ends; a new world restarts it.

## What is in here

- `game/` — the game itself: plain static files, ES modules, no library, no network request.
- `screenshots/` — three renders of the game's own code (title, cave, sealed run).
- `main.ts` — hands `game/` and `screenshots/` in and writes the dossier the judge reads.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
