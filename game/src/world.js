// The game's rules and state, with no drawing and no browser in it: two teams of five, the ball,
// passing, shooting, tackling, stamina, the match clock and the score. step() advances one fixed
// step and returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. The home team attacks to the right, the away team to the left.
import { BALL, GOAL, GOAL_PAUSE, MATCH_MINUTES, MATCH_SECONDS, PITCH, PLAYER, STEP, TEAMS } from './config.js';

export const EVENT_GOAL = 1;
export const EVENT_OVER = 2;
export const EVENT_KICK = 4;
export const EVENT_PASS = 8;
export const EVENT_SHOT = 16;
export const EVENT_SAVE = 32;

const CENTRE = { x: (PITCH.left + PITCH.right) / 2, y: (PITCH.top + PITCH.bottom) / 2 };
const GOAL_CY = CENTRE.y;
const GRAVITY = 520;

/** Formation spots as fractions across the pitch, from the team's own goal. */
const FORMATION = [
  { role: 'gk', x: 0.03, y: 0.5, number: 1 },
  { role: 'df', x: 0.22, y: 0.28, number: 2 },
  { role: 'df', x: 0.22, y: 0.72, number: 3 },
  { role: 'mf', x: 0.42, y: 0.5, number: 6 },
  { role: 'fw', x: 0.6, y: 0.5, number: 9 },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makePlayer(team, slot, mirror) {
  const fx = mirror ? 1 - slot.x : slot.x;
  const x = PITCH.left + fx * (PITCH.right - PITCH.left);
  const y = PITCH.top + slot.y * (PITCH.bottom - PITCH.top);
  return {
    team, role: slot.role, number: slot.number,
    x, y, vx: 0, vy: 0, homeX: x, homeY: y,
    faceX: mirror ? -1 : 1, faceY: 0,
    stamina: PLAYER.staminaMax, tackleTimer: 0, protectTimer: 0, sprinting: false,
  };
}

export function createMatch(random) {
  const players = [];
  for (const slot of FORMATION) players.push(makePlayer('home', slot, false));
  for (const slot of FORMATION) players.push(makePlayer('away', slot, true));

  const ball = { x: CENTRE.x, y: CENTRE.y, vx: 0, vy: 0, z: 0, vz: 0, owner: null, lastTouch: null };
  const state = {
    players, ball,
    score: { home: 0, away: 0 },
    clock: 0, // match minutes, 0..90
    phase: 'play', // play | goal | over
    goalTimer: 0,
    goalScorer: null,
    kickoffTeam: 'home',
    controlled: 4, // index into players: the home forward starts with the ball
    crowd: 0.15,
    passTarget: null,
    stats: { shotsHome: 0, shotsAway: 0, passesHome: 0, passesAway: 0 },
  };

  function resetPositions(kickoffTeam) {
    for (const player of players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.stamina = PLAYER.staminaMax;
      player.tackleTimer = 0;
      player.faceX = player.team === 'home' ? 1 : -1;
      player.faceY = 0;
    }
    ball.x = CENTRE.x;
    ball.y = CENTRE.y;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.owner = players.find((p) => p.team === kickoffTeam && p.role === 'mf') ?? null;
    ball.lastTouch = ball.owner;
    if (ball.owner !== null) ball.owner.protectTimer = PLAYER.firstTouchProtect;
    state.passTarget = null;
    state.kickoffTeam = kickoffTeam;
  }

  function reset() {
    state.score.home = 0;
    state.score.away = 0;
    state.clock = 0;
    state.phase = 'play';
    state.goalTimer = 0;
    state.goalScorer = null;
    state.crowd = 0.15;
    state.stats.shotsHome = 0;
    state.stats.shotsAway = 0;
    state.stats.passesHome = 0;
    state.stats.passesAway = 0;
    resetPositions('home');
    state.controlled = players.indexOf(ball.owner);
  }

  function attackGoalX(team) {
    return team === 'home' ? PITCH.right : PITCH.left;
  }

  function nearestOutfielder(team) {
    let best = null;
    let bestDistance = Infinity;
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      if (player.team !== team || player.role === 'gk') continue;
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    }
    return best;
  }

  function movePlayer(player, tx, ty, sprint, dt) {
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    const wantSprint = sprint && player.stamina > 1 && d > 24;
    const maxSpeed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    player.sprinting = wantSprint && d > 4;
    if (d > 4) {
      const speed = Math.min(maxSpeed, d * 8);
      player.vx = (dx / d) * speed;
      player.vy = (dy / d) * speed;
      player.faceX = dx / d;
      player.faceY = dy / d;
    } else {
      player.vx = 0;
      player.vy = 0;
    }
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.x = clamp(player.x, PITCH.left - 8, PITCH.right + 8);
    player.y = clamp(player.y, PITCH.top - 8, PITCH.bottom + 8);
    if (player.sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    if (player.tackleTimer > 0) player.tackleTimer -= dt;
    if (player.protectTimer > 0) player.protectTimer -= dt;
  }

  function steerToSpot(player, dt) {
    // Formation spot, pulled toward the ball so the team shifts as a unit.
    const shiftX = (ball.x - CENTRE.x) * 0.22;
    const shiftY = (ball.y - CENTRE.y) * 0.3;
    const tx = clamp(player.homeX + shiftX, PITCH.left + 20, PITCH.right - 20);
    const ty = clamp(player.homeY + shiftY, PITCH.top + 20, PITCH.bottom - 20);
    movePlayer(player, tx, ty, false, dt);
  }

  function goalkeeperSpot(player) {
    const goalX = player.team === 'home' ? PITCH.left : PITCH.right;
    const inX = player.team === 'home' ? goalX + 26 : goalX - 26;
    // A keeper shades toward the ball but never mirrors it: the corners stay open.
    const y = clamp(GOAL_CY + (ball.y - GOAL_CY) * 0.8, GOAL_CY - 95, GOAL_CY + 95);
    return { x: inX, y };
  }

  function bestPassTarget(owner) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== owner.team || mate === owner || mate.role === 'gk') continue;
      // Lead the pass ahead of the teammate, toward the attack.
      const attackX = attackGoalX(owner.team);
      const leadX = mate.x + (attackX - mate.x) * 0.08 + mate.vx * 0.25;
      const leadY = mate.y + mate.vy * 0.25;
      const dx = leadX - owner.x;
      const dy = leadY - owner.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 40 || dist > 620) continue;
      // Prefer a forward pass, and a receiver no opponent is standing on.
      const forward = owner.team === 'home' ? dx / dist : -dx / dist;
      let nearestFoe = Infinity;
      for (const foe of players) {
        if (foe.team === owner.team) continue;
        nearestFoe = Math.min(nearestFoe, distance(foe.x, foe.y, leadX, leadY));
      }
      const score = forward * 1.6 + Math.min(nearestFoe, 220) / 220 + (mate.role === 'fw' ? 0.25 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { mate, x: leadX, y: leadY };
      }
    }
    return best;
  }

  function passBall(owner) {
    const target = bestPassTarget(owner);
    if (target === null) return 0;
    const dx = target.x - ball.x;
    const dy = target.y - ball.y;
    const dist = Math.hypot(dx, dy);
    // A pass the receiver can actually trap: slower over short ground, never so fast the
    // ball sails past its man and rolls to the other keeper.
    const speed = Math.min(BALL.passSpeed, Math.max(300, dist * 1.7));
    ball.vx = (dx / dist) * speed;
    ball.vy = (dy / dist) * speed;
    ball.z = 6;
    ball.vz = 70;
    ball.owner = null;
    ball.lastTouch = owner;
    state.passTarget = target.mate;
    if (owner.team === 'home') state.stats.passesHome += 1;
    else state.stats.passesAway += 1;
    return EVENT_PASS;
  }

  function shootBall(owner, aimX, aimY) {
    const goalX = attackGoalX(owner.team);
    // Aim at the far corner from the keeper, with a little error.
    const keeper = players.find((p) => p.team !== owner.team && p.role === 'gk');
    const corner = keeper && keeper.y > GOAL_CY ? GOAL_CY - GOAL.halfWidth + 14 : GOAL_CY + GOAL.halfWidth - 14;
    const tx = aimX ?? goalX;
    const ty = aimY ?? corner + (random() - 0.5) * 56; // some shots drift wide of the post
    const dx = tx - ball.x;
    const dy = ty - ball.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = BALL.shootSpeed * (0.95 + Math.min(dist, 500) / 1200);
    ball.vx = (dx / dist) * speed;
    ball.vy = (dy / dist) * speed;
    ball.z = 4;
    ball.vz = 150 + random() * 60; // a shot rises
    ball.owner = null;
    ball.lastTouch = owner;
    if (owner.team === 'home') state.stats.shotsHome += 1;
    else state.stats.shotsAway += 1;
    return EVENT_SHOT;
  }

  function tryTackle(defender) {
    if (ball.owner === null || ball.owner.team === defender.team) return false;
    if (defender.tackleTimer > 0) return false;
    if (ball.owner.protectTimer > 0) return false; // a first touch cannot be tackled away
    if (distance(defender.x, defender.y, ball.x, ball.y) > 26) return false;
    defender.tackleTimer = PLAYER.tackleCooldown;
    // A standing tackle wins the ball about half the time it connects.
    if (random() < 0.55) {
      ball.owner = defender;
      ball.lastTouch = defender;
      defender.protectTimer = PLAYER.firstTouchProtect;
      return true;
    }
    return false;
  }

  function aiWithBall(owner, dt) {
    const goalX = attackGoalX(owner.team);
    const distGoal = distance(owner.x, owner.y, goalX, GOAL_CY);
    const move = { x: 0, y: 0, sprint: false, pass: false, shoot: false };
    // A keeper who has the ball distributes at once instead of dribbling upfield.
    if (owner.role === 'gk') return { ...move, pass: true };
    if (distGoal < 300) {
      // In range: shoot, unless a defender is right on top of the ball.
      let pressure = Infinity;
      for (const foe of players) {
        if (foe.team !== owner.team) pressure = Math.min(pressure, distance(foe.x, foe.y, owner.x, owner.y));
      }
      if (pressure > 34 || random() < dt * 6) return { ...move, shoot: true };
      return { ...move, pass: true };
    }
    // Dribble toward goal. A defender standing in the way is beaten around, not through:
    // sidestep to the emptier side while keeping the forward drive.
    let nearestFoe = null;
    let nearestD = Infinity;
    for (const foe of players) {
      if (foe.team === owner.team) continue;
      const d = distance(foe.x, foe.y, owner.x, owner.y);
      if (d < nearestD) {
        nearestD = d;
        nearestFoe = foe;
      }
    }
    let gx = goalX - owner.x;
    let gy = (GOAL_CY + (owner.y - GOAL_CY) * 0.4) - owner.y;
    const gl = Math.hypot(gx, gy) || 1;
    gx /= gl;
    gy /= gl;
    if (nearestFoe !== null && nearestD < 90) {
      const fx = (nearestFoe.x - owner.x) / nearestD;
      const fy = (nearestFoe.y - owner.y) / nearestD;
      if (fx * gx + fy * gy > 0.3) {
        // The nearest defender is in the driving lane: step to the emptier side.
        let foesAbove = 0;
        let foesBelow = 0;
        for (const foe of players) {
          if (foe.team === owner.team) continue;
          if (Math.abs(foe.x - owner.x) < 260) {
            if (foe.y < owner.y) foesAbove += 1;
            else foesBelow += 1;
          }
        }
        const side = foesAbove <= foesBelow ? -1 : 1;
        const px = -gy * side;
        const py = gx * side;
        gx = gx * 0.45 + px * 0.85;
        gy = gy * 0.45 + py * 0.85;
        const len = Math.hypot(gx, gy) || 1;
        gx /= len;
        gy /= len;
      }
    }
    move.x = gx;
    move.y = gy;
    move.sprint = owner.stamina > 20 && nearestD > 45;
    // Sometimes pick a pass instead of dribbling into trouble: a rate per second, not per step.
    if (nearestD < 45 && random() < dt * 3) move.pass = true;
    return move;
  }

  function applyMove(player, move, dt) {
    const tx = player.x + move.x * 100;
    const ty = player.y + move.y * 100;
    movePlayer(player, tx, ty, move.sprint, dt);
  }

  function separatePlayers() {
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function stepBall(dt) {
    if (ball.owner !== null) {
      const owner = ball.owner;
      ball.x = owner.x + owner.faceX * BALL.dribbleOffset;
      ball.y = owner.y + owner.faceY * BALL.dribbleOffset;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.z = 0;
      ball.vz = 0;
      // Carried across the line inside the mouth: a goal, like a loose ball crossing.
      if (ball.x < PITCH.left + BALL.radius && Math.abs(ball.y - GOAL_CY) < GOAL.halfWidth) return goalScored('away');
      if (ball.x > PITCH.right - BALL.radius && Math.abs(ball.y - GOAL_CY) < GOAL.halfWidth) return goalScored('home');
      return 0;
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.z > 0 || ball.vz !== 0) {
      ball.z += ball.vz * dt;
      ball.vz -= GRAVITY * dt;
      if (ball.z <= 0) {
        ball.z = 0;
        ball.vz = Math.abs(ball.vz) > 120 ? -ball.vz * 0.35 : 0;
      }
    }
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const next = Math.max(0, speed - BALL.friction * speed * dt - BALL.stopSpeed * dt * 0.2);
      ball.vx = (ball.vx / speed) * next;
      ball.vy = (ball.vy / speed) * next;
    }
    // Top and bottom touchlines: the ball bounces back into play.
    if (ball.y < PITCH.top + BALL.radius) {
      ball.y = PITCH.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.6;
    } else if (ball.y > PITCH.bottom - BALL.radius) {
      ball.y = PITCH.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.6;
    }
    // Goal lines: inside the mouth the ball crosses for a goal, otherwise it bounces.
    if (ball.x < PITCH.left + BALL.radius) {
      if (Math.abs(ball.y - GOAL_CY) < GOAL.halfWidth && ball.z < 46) return goalScored('away');
      ball.x = PITCH.left + BALL.radius;
      ball.vx = Math.abs(ball.vx) * 0.6;
    } else if (ball.x > PITCH.right - BALL.radius) {
      if (Math.abs(ball.y - GOAL_CY) < GOAL.halfWidth && ball.z < 46) return goalScored('home');
      ball.x = PITCH.right - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * 0.6;
    }
    return 0;
  }

  function goalScored(team) {
    state.score[team] += 1;
    state.phase = 'goal';
    state.goalTimer = GOAL_PAUSE;
    state.goalScorer = team;
    state.crowd = 1;
    ball.owner = null;
    ball.vx = 0;
    ball.vy = 0;
    return EVENT_GOAL;
  }

  function tryTrap() {
    if (ball.owner !== null) return 0;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > BALL.trapSpeed) {
      // A keeper can still smother a shot, but only one right at him and low: most shots
      // aimed at a corner fly past. (Passes are fast too, so the window must stay small.)
      for (const keeper of players) {
        if (keeper.role !== 'gk') continue;
        if (distance(keeper.x, keeper.y, ball.x, ball.y) < 30 && ball.z < 45) {
          ball.owner = keeper;
          ball.lastTouch = keeper;
          keeper.protectTimer = PLAYER.firstTouchProtect;
          state.passTarget = null;
          return EVENT_SAVE;
        }
      }
      return 0;
    }
    let best = null;
    let bestD = Infinity;
    for (const player of players) {
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < PLAYER.trapRadius && d < bestD) {
        best = player;
        bestD = d;
      }
    }
    if (best !== null) {
      ball.owner = best;
      ball.lastTouch = best;
      best.protectTimer = PLAYER.firstTouchProtect;
      state.passTarget = null;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      return EVENT_KICK;
    }
    return 0;
  }

  /**
   * One fixed step. `input` steers the controlled home player: { x, y, sprint, pass, shoot,
   * shootX, shootY }. Returns event flags for the sounds and announcements.
   */
  function step(dt, input) {
    let events = 0;
    if (state.phase === 'over') return 0;
    if (state.phase === 'goal') {
      state.goalTimer -= dt;
      state.crowd = Math.max(0.3, state.crowd - dt * 0.25);
      if (state.goalTimer <= 0) {
        // The team that conceded kicks off.
        const conceding = state.goalScorer === 'home' ? 'away' : 'home';
        state.phase = 'play';
        state.goalScorer = null;
        resetPositions(conceding);
        state.controlled = players.indexOf(ball.owner);
      }
      return 0;
    }

    state.clock += (dt * MATCH_MINUTES) / MATCH_SECONDS;
    state.crowd = Math.max(0.12, state.crowd - dt * 0.06);
    if (state.clock >= MATCH_MINUTES) {
      state.clock = MATCH_MINUTES;
      state.phase = 'over';
      ball.owner = null;
      return EVENT_OVER;
    }

    // Who the player controls: the home outfielder nearest the ball.
    state.controlled = nearestOutfielder('home') ?? state.controlled;
    const controlled = players[state.controlled];

    // Steer every player. The ball's owner is steered by the ball-owner block below, not here.
    for (let i = 0; i < players.length; i += 1) {
      const player = players[i];
      if (ball.owner === player) continue;
      if (player.role === 'gk') {
        const spot = goalkeeperSpot(player);
        // A keeper comes for a slow loose ball near the goal only when no opponent is close
        // enough to punish the space behind him; otherwise he hurries back to his line.
        let rush = false;
        if (ball.owner === null && Math.hypot(ball.vx, ball.vy) < 250) {
          const distToBall = distance(player.x, player.y, ball.x, ball.y);
          let nearestFoe = Infinity;
          for (const foe of players) {
            if (foe.team !== player.team) nearestFoe = Math.min(nearestFoe, distance(foe.x, foe.y, ball.x, ball.y));
          }
          rush = distToBall < 90 && nearestFoe > 120;
        }
        if (rush) movePlayer(player, ball.x, ball.y, false, dt);
        else movePlayer(player, spot.x, spot.y, distance(player.x, player.y, spot.x, spot.y) > 80, dt);
        continue;
      }
      if (player === controlled) {
        applyMove(player, { x: input.x, y: input.y, sprint: input.sprint }, dt);
        continue;
      }
      const ballOwnedByUs = ball.owner !== null && ball.owner.team === player.team;
      const ballLoose = ball.owner === null;
      const closestToBall = nearestOutfielder(player.team) === i;
      if (ballLoose && ball.lastTouch !== null && ball.lastTouch.team === player.team && player === state.passTarget) {
        // The pass's intended receiver meets the ball instead of holding his spot.
        movePlayer(player, ball.x + ball.vx * 0.35, ball.y + ball.vy * 0.35, true, dt);
      } else if ((ballLoose || !ballOwnedByUs) && closestToBall) {
        // Press the ball: chase it, and tackle when close. Press at walking pace when the
        // ball is owned — a sprinting press catches every carrier in midfield and the match
        // never reaches either box. Sprint only for a loose ball.
        movePlayer(player, ball.x, ball.y, ballLoose, dt);
      } else if (ballOwnedByUs && ball.owner !== player) {
        // Make a run: push upfield into space while a teammate has the ball, drifting away
        // from the nearest marker so the pass has a lane to find.
        const attackX = attackGoalX(player.team);
        let nearestFoe = null;
        let nearestD = Infinity;
        for (const foe of players) {
          if (foe.team === player.team) continue;
          const d = distance(foe.x, foe.y, player.x, player.y);
          if (d < nearestD) {
            nearestD = d;
            nearestFoe = foe;
          }
        }
        const shiftX = (ball.x - CENTRE.x) * 0.22;
        const shiftY = (ball.y - CENTRE.y) * 0.3;
        let tx = clamp(player.homeX + shiftX + (player.team === 'home' ? 150 : -150) * (player.role === 'fw' ? 1 : 0.4), PITCH.left + 20, PITCH.right - 20);
        let ty = clamp(player.homeY + shiftY, PITCH.top + 20, PITCH.bottom - 20);
        if (nearestFoe !== null && nearestD < 110) {
          const away = nearestFoe.y > player.y ? -1 : 1;
          ty = clamp(ty + away * 70, PITCH.top + 20, PITCH.bottom - 20);
        }
        movePlayer(player, tx, ty, false, dt);
      } else {
        steerToSpot(player, dt);
      }
    }

    // The controlled player's ball actions.
    if (ball.owner === controlled) {
      if (input.shoot) events |= shootBall(controlled, input.shootX, input.shootY);
      else if (input.pass) events |= passBall(controlled);
    }
    // An AI player with the ball plays it.
    for (const player of players) {
      if (player === controlled) continue;
      if (ball.owner === player) {
        const move = aiWithBall(player, dt);
        if (move.shoot) events |= shootBall(player);
        else if (move.pass) events |= passBall(player);
        else applyMove(player, move, dt);
      }
    }

    // Tackles: anyone standing on the ball carrier can win it.
    for (const player of players) {
      if (ball.owner !== null && player !== ball.owner) tryTackle(player);
    }

    events |= stepBall(dt);
    events |= tryTrap();
    separatePlayers();
    return events;
  }

  reset();
  return { state, reset, step, shootBall, passBall, aiWithBall };
}

export { CENTRE, GOAL_CY };
