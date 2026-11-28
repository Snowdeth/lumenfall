# Lumenfall

Voxel sandbox in a cave where gravity pulls **up**: you fall to the ceiling and walk hanging from it.
Mine stone overhead, place blocks to cross the dark, and carry twelve light seeds out of the deepest rooms.

Built with Freebuff for make.fun's *Make Minecraft (with a twist!)* bounty.

## Play

```
node serve.ts        # then open http://localhost:8080
```

Controls: WASD to walk, Space to dive down, Shift to descend, left click to mine, right click to place,
Esc for the menu. Three falls and the run ends; a new world restarts it.

## What is in here

- `game/` — the game itself: plain static files, ES modules, no library, no network request.
- `screenshots/` — three renders of the game's own code (title, cave, sealed run).
- `main.ts` — hands `game/` and `screenshots/` in and writes the dossier the judge reads.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

MIT licensed.
