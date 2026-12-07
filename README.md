# Neon Strikers — Night Cup Final

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/saifulsidik801-ship-it/neon-strikers-night-cup/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/saifulsidik801-ship-it/neon-strikers-night-cup/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 11v11 night-cup soccer game in the browser. Two named squads — MERAH FC
(Raka 9, Bimo 7, Sakti 8, Dedi 4, Agus 1) vs BIRU UTD (Fajar 10, Rian 11,
Yoga 6, Eko 5, Budi 1) — play two 90-second halves under floodlights in
light rain. Passing, pressing, shooting and stamina decide it; the crowd
reacts to every goal.

## Play

Serve `game/` with any static server and open `index.html` in desktop Chrome:

```
cd game && python3 -m http.server 8080
```

- **WASD / panah** — move (controls the teammate nearest the ball)
- **Spasi** — pass to the best open teammate
- **X** — shoot (or click the pitch to aim a shot there)
- **Shift** — sprint (drains stamina; tired players are slower and shoot weaker)
- **P** — pause, **R** — restart, **M** — mute

A demo bot (`?bot=1`) drives the same inputs a human uses, and
`?autostart=1` skips the title screen.

## What is inside

- `game/src/config.js` — the squads, the pitch, the rules
- `game/src/world.js` — pitch, goals, stands, floodlights, rain
- `game/src/players.js` — character sprites, movement, stamina
- `game/src/ai.js` — teammate/opponent state machines, goalkeeper
- `game/src/ball.js` — ball physics, goals, restarts
- `game/src/vfx.js` — pooled kick dust, goal confetti, ball trail, shake
- `game/src/audio.js` — synthesized whistle, kick, crowd (WebAudio, no files)
- `game/src/hud.js` — scoreboard, clock, stats, minimap, banners
- `game/src/camera.js` — smooth broadcast follow camera
- `game/src/bot.js` — the demo bot (real inputs, real play)
- `game/src/main.js` — boot, match flow, main loop

Art: the pitch, the crowd and both player characters are AI-generated
photographs made for this game. The engine is Three.js r160, vendored under
`game/vendor/`. Sounds are synthesized in code; no audio files are shipped.

Built for make.fun's best-soccer-game-20261207-1600 bounty.
