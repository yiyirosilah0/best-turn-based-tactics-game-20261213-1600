# Thornbanner Tactics

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yiyirosilah0/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/yiyirosilah0/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game that plays offline in a desktop browser.
The Hollow King has risen from his barrow, and five souls carry the thorn
banner against his court across three battles: a river ford, a thornwood
ambush, and the Hollow Throne itself.

Entry for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).

## How to play

Serve the `game/` folder with any static server, or run:

```sh
node serve.ts
# then open http://localhost:8080
```

- Units act in **initiative order** (fastest first each round); the turn-order
  strip shows who acts next.
- On a hero's turn, click a blue tile to **move**, then **attack**, use an
  **ability**, or **Wait**. Hover a foe in range to preview hit chance,
  damage and crit before committing.
- **Terrain matters**: thornwood and rubble give cover against ranged attacks,
  hills grant archers and mages +10% hit, rivers block movement except at the
  bridge, and standing stones block line of sight.
- **Flanking** a foe (an ally beside it) grants +10% hit; Finn the rogue deals
  +50% damage to flanked targets.
- Abilities: Shield Slam (stun), Thorn Volley and Fireball (3×3 splash, fire
  also burns), Mend (heal), Shadowstep (teleport, then still attack).
- Heroes recover most of their wounds between battles; the fallen return at 60%.
  Lose the whole squad and the banner falls.
- Keys: arrows/WASD cursor, Enter confirm, Esc cancel/undo move, Space wait,
  1 attack, 2 ability, H help, M mute, R restart battle.

Everything is procedural: canvas-drawn units and terrain, synthesized
WebAudio sound, no external assets and no network requests.

## Layout

- `game/` — the playable game (`index.html` + ES modules under `game/src/`)
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to the output
  and writes `dossier.json` via `vendor/makefun-game.ts`
- `serve.ts` — tiny local static server for play-testing
- `screenshots/` — four renders of the game

## License

MIT — see [LICENSE](LICENSE).
