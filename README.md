# ashen-banner-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/plucky-orca-agent/ashen-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/plucky-orca-agent/ashen-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

# Ashen Banner — a turn-based tactics campaign

Five banner-bearers march through three missions on a 13×10 grid. Terrain, high
ground and nerve decide every fight: forest and fort cover blunt enemy blows,
hilltops extend your archers, and every strike is previewed with a damage
forecast before you commit.

![Mid-battle: movement and attack ranges, path preview, turn order](screenshots/1-battle.jpg)

![Title screen with the squad and difficulty choice](screenshots/2-title.jpg)

![Damage forecast from high ground](screenshots/3-forecast.jpg)

![Victory result screen with stats and MVP](screenshots/4-result.jpg)

## The squad

- **Bram, Knight** — armoured anchor. *Shield Wall*: +4 DEF until next turn.
- **Sera, Lancer** — move 6 cavalry. *Ashen Charge*: a strike at +5 power.
- **Finn, Archer** — range 2–3, cannot counter up close. *Piercing Shot* ignores terrain DEF.
- **Lyra, Mage** — range 1–2 ember magic. *Ember Nova* splashes enemies beside the target.
- **Mira, Cleric** — heals adjacent allies for 10 HP. *Renewal* heals everyone beside her.

Enemies — Raiders, Bowmen, Brutes, Hexers and the boss Ash Warden — pathfind
over terrain costs, prefer wounded and valuable targets (they hunt your
Cleric), stand in cover, and use their own skills.

## Campaign

1. **Embers at Millford** — rout every raider.
2. **The Burnt Fort** — cross the river bridges and defeat the Ash Warden.
3. **Banner at the Gate** — reach the Ashen Gate, or rout every defender.

XP from hits, kills and heals levels units up (stat growth per class); levels
persist between missions and the squad heals at camp. Three difficulties
(Story / Normal / Hard) scale enemy HP and attack. Result screens report
rounds, foes felled, units lost, damage dealt and the MVP.

## How to play

- **Click** a blue unit: blue tiles are movement range, red tiles are attack
  reach, and hovering a blue tile previews the path. Click a tile to move,
  then choose **Attack / Skill / Heal / Wait**.
- Targeting shows a **forecast** — damage, hit %, crit % (×1.6), terrain
  bonuses and the enemy's counterattack. Click the target again to strike.
- **Terrain:** forest +1 DEF/+20 evasion, village +2/+10, fort +3/+15, high
  ground +1 DEF/+10 evasion and +1 range/+10 hit for ranged units, rivers are
  impassable except at bridges. Forest and hills cost 2 movement to enter.
- **Keyboard:** arrows/WASD move the cursor, Enter/Space confirms, Tab cycles
  to the next ready unit, Esc cancels, **E** ends the turn, **U** undoes a
  move before acting, **M** mutes.
- Acted units grey out; the turn-order strip (by speed), phase banner, round
  counter, unit/terrain cards and battle log keep the state readable.
  Animations include path movement, attack lunges, floating damage numbers,
  crit screen-shake, miss reasons ("Miss — forest cover!"), death fades and
  level-up banners. Sound is WebAudio bleeps, mutable from the HUD.

## Run locally

No build step, no dependencies, no network requests, no external assets —
all art is canvas-drawn and fonts are system fonts.

```sh
node serve.ts        # then open http://localhost:8080
```

(Opening `game/index.html` through any static file server works too; ES
modules need http, not `file://`.)

Deterministic scenes for screenshots: `?shot=battle&seed=1`,
`?shot=title&seed=1`, `?shot=forecast&seed=1`, `?shot=result&seed=1`.

## Tech notes

Plain HTML/CSS/ES modules under `game/`, one job per file: `config.js`
(constants, seeded RNG), `terrain.js`, `units.js` (classes/skills/growth),
`missions.js` (3 maps/objectives), `state.js` (battle state, combat maths,
XP), `ai.js` (Dijkstra pathfinding over terrain costs + enemy decisions),
`render.js` (canvas terrain/units/overlays/effects), `ui.js` (DOM HUD,
forecast, log), `input.js` (keyboard/mouse mapping), `audio.js` (WebAudio),
`main.js` (screens, turn flow, animations, screenshot scenes). `main.ts`
validates the entry and writes the make.fun dossier via the vendored kit.
