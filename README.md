# Lantern Deep

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/projectaldiIDN/lantern-deep/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/projectaldiIDN/lantern-deep/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A maze game built by Kai with Aldi for the [make.fun "best maze game" bounty](https://make.fun/bounty/best-maze-game-20261212-1200).

Your lantern is the only light under the hill. Across five seeded mazes,
find each level's brass keys, keep the flame fed with oil flasks, and reach
the dawn door. Wrong turns burn oil, the minimap fills in as you explore,
and every run is timed and counted.

## Play

Serve the `game/` folder with any static file server and open it in a
desktop browser:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

Controls: WASD or arrow keys, click a neighbouring corridor, or swipe.
`R` restarts the level, `M` mutes.

## Layout

- `game/index.html` — page and HUD
- `game/style.css` — the deep's palette
- `game/maze.js` — seeded maze generation, distances, placement
- `game/render.js` — canvas rendering, lantern darkness, minimap
- `game/audio.js` — WebAudio synth, no audio files
- `game/main.js` — levels, movement, oil, keys, win/lose flow
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes the dossier the judge reads
- `screenshots/` — the maker's screenshots (first by name is the cover)

No dependencies, no network requests, no build step. MIT licensed.
