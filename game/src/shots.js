// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from
// a fresh match for a fixed number of steps, steered by an autopilot that plays the home team the
// way a player would (chase the ball, pass to the open teammate, shoot in range), so the frame is
// what a real match looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 24;
/** Upper bound on the steps an end scene may take: the clock pauses for goal celebrations,
 * so a match with many goals runs longer than 120 seconds of steps. */
const END_LIMIT_SECONDS = 400;

/** Steer the controlled home player the way the AI steers its own: with the ball, play it like
 * a player would; off it, meet a pass meant for him, press when he is the nearest man, and
 * otherwise make a run or hold his shape. Chasing the ball at all times is how a bad amateur
 * plays, and it shows in the scoreline. */
function autopilotInput(match) {
  const state = match.state;
  const controlled = state.players[state.controlled];
  const ball = state.ball;
  if (ball.owner === controlled) {
    const move = match.aiWithBall(controlled, STEP);
    return {
      x: move.x, y: move.y, sprint: move.sprint,
      pass: move.pass, shoot: move.shoot, shootX: undefined, shootY: undefined,
    };
  }
  let tx;
  let ty;
  let sprint = false;
  if (ball.owner === null && state.passTarget === controlled) {
    // Meet the pass.
    tx = ball.x + ball.vx * 0.35;
    ty = ball.y + ball.vy * 0.35;
    sprint = true;
  } else {
    let nearest = null;
    let nearestD = Infinity;
    for (const player of state.players) {
      if (player.team !== 'home' || player.role === 'gk') continue;
      const d = Math.hypot(player.x - ball.x, player.y - ball.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = player;
      }
    }
    const centreX = 640;
    const centreY = 380;
    if ((ball.owner === null || ball.owner.team !== 'home') && nearest === controlled) {
      // Press the ball; sprint for a loose one — a walking chase lets the other team's
      // forward reach a loose ball in the box first, and the first touch is protected.
      tx = ball.x;
      ty = ball.y;
      sprint = ball.owner === null;
    } else if (ball.owner !== null && ball.owner.team === 'home') {
      // Make a run upfield into space.
      const push = controlled.role === 'fw' ? 150 : 60;
      tx = controlled.homeX + (ball.x - centreX) * 0.22 + push;
      ty = controlled.homeY + (ball.y - centreY) * 0.3;
    } else {
      // Hold shape, shifted toward the ball.
      tx = controlled.homeX + (ball.x - centreX) * 0.22;
      ty = controlled.homeY + (ball.y - centreY) * 0.3;
    }
  }
  const dx = tx - controlled.x;
  const dy = ty - controlled.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d, sprint, pass: false, shoot: false, shootX: undefined, shootY: undefined };
}

/**
 * Set `match` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best result to show.
 */
export function stageShot(name, match) {
  match.reset();
  if (name !== 'play' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: '' };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let index = 0; index < limit / STEP; index += 1) {
    match.step(STEP, autopilotInput(match));
    if (name === 'end' && match.state.phase === 'over') break;
  }
  if (name === 'end') {
    const { home, away } = match.state.score;
    const best = home >= away ? `Foxes ${home}–${away} Sharks` : `Foxes ${home}–${away} Sharks`;
    return { screen: SCREEN_OVER, best };
  }
  return { screen: SCREEN_PLAY, best: '' };
}
