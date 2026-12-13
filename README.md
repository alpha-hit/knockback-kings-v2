# KNOCKBACK KINGS! — Shove 'Em Off the Sky! 👑🌀

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/alpha-hit/knockback-kings-v2/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/alpha-hit/knockback-kings-v2/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Every hit SHOVES. Ring-outs beat hit points.**

A bright, instantly-readable turn-based tactics game on a floating
sky-island. The first screen *is* the battle: Bruno the Bruiser is
already selected, blue tiles show his move, and a fat red arrow with a
pulsing **🌀 RING OUT!** pill shows exactly where his first shove will
send the Grunt — off the island.

![Battle 1](screenshots/battle1.png)

## How to play

1. **Pick a hero** — click one, or press `1`–`3`. Bruno 🦁 (shove 3),
   Pippa 🦊 (ranged shove), Zara 🦉 (AoE nova). Each moves *and* acts
   once per turn, in any order.
2. **Move** — click a blue tile. **Attack** — click a red-ringed foe.
   The arrow forecasts the foe's flight path before you commit.
3. **Ring them out** — shove a foe past the ⚠️ edge for an instant
   **RING OUT (+300)**, whatever its HP. Slamming foes into rocks or
   into each other deals crash damage.
4. **Mind the edge yourself** — foes telegraph their target (🎯 label +
   dashed line), hunt your weakest hero, and deliberately shove heroes
   toward the drop. Heavy foes (⚓) resist knockback.
5. **Specials** — Ground Slam, Triple Shove, Nova Push (`Q` or the card
   button), 3-turn cooldowns.
6. **Win the sky** — clear Clover Sky-Isle and The Broken Bridge, then
   dethrone **KING GORGO** 🦍. Stars, score, ring-out/KO counters.

## Controls

- **Mouse / touch** — select hero, move, attack, specials, END TURN
- **1–3** pick hero · **Q** special · **E / Space** end turn · **M** mute · **R** restart

## Run it

```sh
node serve.ts
# open http://localhost:8124
```

Or simply open `game/index.html` in a browser. No build step, no
dependencies, no external assets — all art is drawn on canvas and all
sound is synthesized with WebAudio, so it works fully offline.
Headless checks: open `game/index.html?autotest=1` (13 logic tests).

## What's inside

- `game/index.html` / `game/style.css` / `game/game.js` — the complete game
- `main.ts` — entrypoint that assembles the hand-in output (`dossier.json` + game files)
- `serve.ts` — tiny zero-dependency static server
- `screenshots/battle1.png` — first screen

Original code, art and names, written for this competition. MIT licensed.
