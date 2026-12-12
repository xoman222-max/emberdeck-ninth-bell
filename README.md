# Emberdeck — Ashes of the Ninth Bell

[![make.fun](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/xoman222-max/emberdeck-ninth-bell/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/xoman222-max/emberdeck-ninth-bell/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)

A complete, original **roguelike deckbuilder** that plays offline in a desktop browser from static files — no build step, no network requests, no external assets. Built for the [make.fun bounty](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600) "Make the best roguelike deckbuilder game".

The city drowned, the bells kept ringing, and something at the top of the Ashen Spire is ringing them. Pick a hero, climb three flooded acts of branching room maps, forge a deck, and silence the Ashen God.

## What's inside

- **3 heroes** with distinct archetypes — Ash Warden (Strength/Block), Tide Oracle (draw/scry/Brine), Thorn Duelist (multi-hit/Dexterity/Thorns)
- **78 cards** (70 collectible: attacks, skills, powers; common/uncommon/rare; every card upgradeable) with a data-driven effect engine: multi-hit, AoE, exhaust, retain, ethereal, scry, copy-next, X-style finishers, status curses (Cinder, Silt)
- **22 enemy kinds** with visible intents — 16 regulars across 3 acts, 3 elites, 3 bosses (The Ninth Bell, The Drowned King, The Ashen God) that summon, buff, debuff and heal
- **Branching map** per act: 15 floors of battles, elites, events, shops, rest sites and treasure, ending in a boss room
- **32 relics** (starter/common/uncommon/rare/boss, incl. energy relics with real downsides), **14 potions**, **12 events** with branching choices
- **Shop** with cards/relics/potions/card removal, **rest sites** (heal / smith / dig / lift), card rewards with skip
- **Ascension 0–10** difficulty ladder unlocked by winning, **seeded runs** + daily seed, **meta progression** (runs, victories, records) and **save/continue**, all in localStorage
- **Synthesized audio** — WebAudio sound effects and an ambient bell-and-pad loop, zero audio files; settings for sound/music/volume/screen shake
- **Keyboard + mouse**: click cards and targets, or `1`–`0` to play, `Space` end turn, `D` deck, `H` help, `Esc` cancel
- Painterly DOM/CSS/SVG art generated in code: act-tinted cathedral-city scenery, rising embers, floating combat numbers, card fan with hover zoom

## Play

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts        # http://localhost:8080
```

Or open `game/index.html` through a local server of your choice. Screenshot states: `?shot=combat|map|reward|boss|title&seed=emberdeck`.

## Layout

- `game/index.html` + `game/style.css` — page and all styling
- `game/src/data.js` — content tables (heroes, cards, enemies, relics, potions, events, acts)
- `game/src/engine.js` — run state, seeded RNG, map generation, combat resolution, rewards/shop/events, meta progression
- `game/src/main.js` — rendering, input, modals, save/continue, screenshot staging
- `game/src/audio.js` — synthesized SFX + ambient music
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output dir and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — 4 real renders of the game (combat, map, elite reward, boss)

## License

MIT — see `LICENSE`.
