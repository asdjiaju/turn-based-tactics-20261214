# Ember Banner

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/asdjiaju/turn-based-tactics-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/asdjiaju/turn-based-tactics-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A turn-based tactics game for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

Five heroes hold a banner against Varg the Warlord across two chapters:
the river ford, then his ruined keep. A 12×9 grid where terrain decides
fights — forest and forts protect, the bridge is a kill-zone, the archer
cannot shoot point-blank, and the mage's Emberfall blasts friend and foe
alike. Every attack shows its forecast (damage / hit / crit, and the
counter) before you commit. The enemy phase hunts your cleric and mage,
secures kills, and the warlord holds his fort until you come to him.

Heroes, each with a skill: Bram the Knight (Shieldwall), Sella the Rider
(Charge), Wren the Archer (Deadeye), Isolde the Mage (Emberfall 3×3),
Maren the Cleric (Mend). Turn order strip, HP bars, floating combat
text, synthesized sound, keyboard or mouse.

## Play

The game is static files under `game/` with no build step and no network
use. Serve it locally and open it in desktop Chrome:

```
node serve.ts
# then open http://localhost:8080
```

Mouse: click a hero, click a blue tile to move, then Attack / Skill /
Wait. Keys: arrows + Enter, **E** ends the turn, **Esc** cancels or
undoes a move, **M** mutes. Defeat the warlord to win each chapter;
lose every hero and the banner falls.

## Layout

- `game/index.html`, `game/style.css` — the page shell (one canvas)
- `game/src/data.js` — terrain, classes, both battle maps
- `game/src/engine.js` — pure rules: movement, forecasts, combat,
  skills, enemy AI, turn order (no DOM)
- `game/src/art.js` — all artwork, canvas paths at runtime (no assets)
- `game/src/main.js` — state, input, animation, panels, sound, and the
  deterministic `?shot=` screenshot scenes
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the vendored
  make.fun library
- `screenshots/` — real renders of the game (cover first)

MIT licensed. Original game, art, names and sound.
