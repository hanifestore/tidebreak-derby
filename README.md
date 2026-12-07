# Tidebreak Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/hanifestore/tidebreak-derby/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/hanifestore/tidebreak-derby/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5-a-side soccer game: Ember Foxes vs Tide Sharks under the lights, a two-minute
match (the clock runs 0:00 to 90:00), played with keyboard and mouse in a desktop
browser from static files, no network request.

## How to play

- **Move:** WASD or arrow keys. The gold ring marks the player you control; control
  passes automatically to the home outfielder nearest the ball.
- **Sprint:** hold Shift. Sprinting drains stamina (the bar at bottom left) and a
  tired sprinter slows down; it refills when you stop sprinting.
- **Pass:** X — a lead pass to the most open teammate ahead of you.
- **Shoot:** Z, or click the pitch to shoot at the pointer. Shots rise and can beat
  the keeper at the far corner; some drift wide of the post.
- **Pause:** P or Esc. Space or click kicks off and plays again after full time.

## What is in the match

- Two teams of five (keeper + 2 defenders + midfielder + forward) with formation
  spots that shift with the ball, pressing, runs into space, and keepers who shade
  toward the ball, come for loose balls near the goal, and distribute after a save.
- Passing to a teammate who meets the ball, shooting with a rising ball, standing
  tackles, and a short first-touch protection so a player who has just received the
  ball is not tackled off it at once.
- A scoreboard (score, match clock, half, match progress), a goal banner with
  confetti and a crowd that gets on its feet, and a full-time panel with the final
  score, shots and passes.
- Sound is synthesised with WebAudio (kick, pass, whistle, crowd) — no audio files.

## Structure

- `game/index.html` — the page: a canvas and a screen-reader status line.
- `game/src/config.js` — every tuning number and colour.
- `game/src/world.js` — the match: teams, ball physics, AI, goals, clock, stamina.
- `game/src/render.js` — drawing only: pitch, stands, players, HUD, panels.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/audio.js` — synthesised sounds, no audio files.
- `game/src/shots.js` — the staged screenshot scenes (`?shot=start|play|end&seed=N`),
  played by an autopilot through the real rules.
- `game/src/random.js` — the seeded random generator.
- `game/src/main.js` — boot and the one loop; title, play, paused, full time.

## Play it

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and kick off. Screenshots are staged scenes: open
`?shot=start&seed=1`, `?shot=play&seed=1` or `?shot=end&seed=1` and capture the
frame once it paints.
