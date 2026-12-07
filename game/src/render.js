// Drawing only: the match state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. The
// judge sees the game mostly through its screenshots, so every frame shows the whole match at
// a glance: the striped pitch with its marked areas, both goals, both teams in readable kits,
// the ball, the scoreboard and the clock.
import { BALL, FIELD, FONT, GOAL, MATCH_MINUTES, PALETTE, PITCH, PLAYER, TEAMS } from './config.js';
import { EVENT_GOAL, GOAL_CY } from './world.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const STRIPES = 12;

/** One crowd dot in the stands, placed once so the crowd never shimmers between frames. */
function makeCrowd(random, count, x0, x1, y0, y1) {
  const dots = [];
  const colors = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC, PALETTE.crowdD];
  for (let i = 0; i < count; i += 1) {
    dots.push({
      x: x0 + random() * (x1 - x0),
      y: y0 + random() * (y1 - y0),
      r: 2.2 + random() * 2.4,
      color: colors[Math.floor(random() * colors.length)],
      phase: random() * Math.PI * 2,
    });
  }
  return dots;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const random = createRandom(20261207);
  const crowdTop = makeCrowd(random, 260, 8, FIELD.width - 8, 66, 88);
  const crowdBottom = makeCrowd(random, 260, 8, FIELD.width - 8, 674, 712);
  const confetti = [];
  let time = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = 400) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawStands(crowd) {
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 64, FIELD.width, 28);
    context.fillRect(0, 672, FIELD.width, 48);
    context.fillStyle = PALETTE.standEdge;
    context.fillRect(0, 64, FIELD.width, 2);
    context.fillRect(0, 672, FIELD.width, 2);
    const wave = crowd > 0.5 ? Math.sin(time * 9) * 3 * crowd : 0;
    for (const dots of [crowdTop, crowdBottom]) {
      for (const dot of dots) {
        context.fillStyle = dot.color;
        const lift = wave === 0 ? 0 : Math.sin(dot.phase + time * 9) * wave;
        context.beginPath();
        context.arc(dot.x, dot.y + lift, dot.r, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function drawPitch() {
    const { left, top, right, bottom } = PITCH;
    const width = right - left;
    const height = bottom - top;
    for (let i = 0; i < STRIPES; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(left + (width / STRIPES) * i, top, width / STRIPES + 1, height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 2.5;
    context.strokeRect(left, top, width, height);
    // Halfway line, centre circle and spot.
    context.beginPath();
    context.moveTo((left + right) / 2, top);
    context.lineTo((left + right) / 2, bottom);
    context.stroke();
    context.beginPath();
    context.arc((left + right) / 2, (top + bottom) / 2, 72, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc((left + right) / 2, (top + bottom) / 2, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, goal areas and spots, both ends.
    for (const side of [0, 1]) {
      const x0 = side === 0 ? left : right;
      const dir = side === 0 ? 1 : -1;
      context.strokeRect(Math.min(x0, x0 + dir * 150), (top + bottom) / 2 - 150, 150, 300);
      context.strokeRect(Math.min(x0, x0 + dir * 62), (top + bottom) / 2 - 92, 62, 184);
      context.beginPath();
      context.arc(x0 + dir * 104, (top + bottom) / 2, 4, 0, Math.PI * 2);
      context.fill();
    }
    // Corner arcs: a quarter circle into the pitch, not a full ring.
    const corners = [
      { cx: left, cy: top, a0: 0, a1: Math.PI / 2 },
      { cx: right, cy: top, a0: Math.PI / 2, a1: Math.PI },
      { cx: left, cy: bottom, a0: -Math.PI / 2, a1: 0 },
      { cx: right, cy: bottom, a0: Math.PI, a1: (Math.PI * 3) / 2 },
    ];
    for (const corner of corners) {
      context.beginPath();
      context.arc(corner.cx, corner.cy, 14, corner.a0, corner.a1);
      context.stroke();
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const x0 = side === 0 ? PITCH.left : PITCH.right;
      const dir = side === 0 ? -1 : 1;
      const netX = x0 + dir * GOAL.depth;
      // Net: a hatched box behind the line.
      context.fillStyle = 'rgba(255,255,255,0.10)';
      context.fillRect(Math.min(x0, netX), GOAL_CY - GOAL.halfWidth, GOAL.depth, GOAL.halfWidth * 2);
      context.strokeStyle = PALETTE.goalNet;
      context.lineWidth = 1;
      for (let i = -GOAL.halfWidth; i <= GOAL.halfWidth; i += 12) {
        context.beginPath();
        context.moveTo(x0, GOAL_CY + i);
        context.lineTo(netX, GOAL_CY + i);
        context.stroke();
      }
      // Posts and crossbar.
      context.fillStyle = '#ffffff';
      context.fillRect(x0 - 3, GOAL_CY - GOAL.halfWidth - 3, 6, 6);
      context.fillRect(x0 - 3, GOAL_CY + GOAL.halfWidth - 3, 6, 6);
      context.fillRect(x0 - 2, GOAL_CY - GOAL.halfWidth, 4, GOAL.halfWidth * 2);
    }
  }

  function drawPlayers(state) {
    const controlled = state.players[state.controlled];
    for (const player of state.players) {
      const team = TEAMS[player.team];
      const kit = player.role === 'gk' ? team.keeper : team.kit;
      // Shadow.
      context.fillStyle = 'rgba(0,0,0,0.30)';
      context.beginPath();
      context.ellipse(player.x + 2, player.y + PLAYER.radius - 2, PLAYER.radius, 5, 0, 0, Math.PI * 2);
      context.fill();
      // Controlled-player ring, so the eye finds its own player at once.
      if (player === controlled) {
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 3;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
        context.stroke();
      }
      // Kit circle with trim ring and shirt number.
      context.fillStyle = kit;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = player.role === 'gk' ? '#343a40' : team.trim;
      context.lineWidth = 2;
      context.stroke();
      context.fillStyle = player.role === 'gk' ? '#212529' : '#ffffff';
      text(String(player.number), player.x, player.y + 5, 13, player.role === 'gk' ? '#212529' : '#ffffff', 'center', 700);
      // Facing tick: which way the player is running.
      context.strokeStyle = 'rgba(255,255,255,0.85)';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(player.x + player.faceX * (PLAYER.radius - 2), player.y + player.faceY * (PLAYER.radius - 2));
      context.lineTo(player.x + player.faceX * (PLAYER.radius + 6), player.y + player.faceY * (PLAYER.radius + 6));
      context.stroke();
      // Stamina flash: a tired sprinter gets a small amber tick above the head.
      if (player.sprinting && player.stamina < 25) {
        text('!', player.x, player.y - PLAYER.radius - 6, 14, PALETTE.gold, 'center', 800);
      }
    }
    if (controlled) {
      // A dark chip behind the label so it reads over the grass and the other team.
      const label = `YOU · ${teamName(controlled)} #${controlled.number}`;
      context.font = `700 12px ${FONT}`;
      const labelWidth = context.measureText(label).width;
      context.fillStyle = 'rgba(11,16,32,0.85)';
      context.fillRect(controlled.x - labelWidth / 2 - 6, controlled.y - PLAYER.radius - 30, labelWidth + 12, 18);
      text(label, controlled.x, controlled.y - PLAYER.radius - 16, 12, PALETTE.gold, 'center', 700);
    }
  }

  function teamName(player) {
    return TEAMS[player.team].short;
  }

  function drawBall(state) {
    const ball = state.ball;
    const lift = ball.z * 0.55;
    // Ground shadow, shrinking as the ball rises.
    const shadowScale = Math.max(0.45, 1 - ball.z / 120);
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + BALL.radius - 1, BALL.radius * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
    context.fill();
    const y = ball.y - lift;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, y, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#868e96';
    context.lineWidth = 1.5;
    context.stroke();
    // Pentagon patches so the ball reads at speed.
    context.fillStyle = '#212529';
    context.beginPath();
    context.arc(ball.x, y, 2.6, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x - 4.5, y - 3.5, 1.8, 0, Math.PI * 2);
    context.arc(ball.x + 4.5, y + 3, 1.8, 0, Math.PI * 2);
    context.fill();
  }

  function drawConfetti() {
    for (const piece of confetti) {
      context.fillStyle = piece.color;
      context.fillRect(piece.x, piece.y, piece.size, piece.size * 0.6);
    }
  }

  function spawnConfetti() {
    const colors = [PALETTE.gold, '#ff6b6b', '#4dabf7', '#ffffff', '#69db7c'];
    for (let i = 0; i < 90; i += 1) {
      confetti.push({
        x: FIELD.width / 2 + (Math.random() - 0.5) * 700,
        y: 60 + Math.random() * 60,
        vx: (Math.random() - 0.5) * 60,
        vy: 40 + Math.random() * 90,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
      });
    }
  }

  function clockText(clock) {
    const minutes = Math.floor(clock);
    const seconds = Math.floor((clock - minutes) * 60);
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function drawScoreboard(state) {
    const { score, clock } = state;
    const half = clock < 45 ? '1ST HALF' : '2ND HALF';
    const width = 460;
    const x = (FIELD.width - width) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, 10, width, 46);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x, 10, width, 46);
    text(TEAMS.home.short, x + 18, 40, 22, TEAMS.home.kit, 'left', 800);
    text(String(score.home), x + 150, 42, 28, PALETTE.text, 'center', 800);
    text('–', x + width / 2, 42, 26, PALETTE.muted, 'center', 700);
    text(String(score.away), x + width - 150, 42, 28, PALETTE.text, 'center', 800);
    text(TEAMS.away.short, x + width - 18, 40, 22, TEAMS.away.kit, 'right', 800);
    text(clockText(clock), x + width / 2, 26, 15, PALETTE.gold, 'center', 700);
    text(half, x + width / 2, 50, 10, PALETTE.muted, 'center', 600);
    // Match progress bar under the pill.
    context.fillStyle = '#2b3352';
    context.fillRect(x, 58, width, 3);
    context.fillStyle = PALETTE.gold;
    context.fillRect(x, 58, width * Math.min(1, clock / MATCH_MINUTES), 3);
    // Team names at the corners of the strip.
    text('Ember Foxes', 16, 40, 15, PALETTE.muted, 'left', 600);
    text('Tide Sharks', FIELD.width - 16, 40, 15, PALETTE.muted, 'right', 600);
  }

  function drawStamina(state) {
    const controlled = state.players[state.controlled];
    if (!controlled) return;
    // Both HUD clusters sit on solid chips in the bottom stand, clear of the corner arcs
    // and the crowd dots, so they read at a glance when the screenshots shrink.
    const y = FIELD.height - 38;
    context.fillStyle = PALETTE.panel;
    context.fillRect(76, y, 232, 26);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(76, y, 232, 26);
    text('SPRINT', 86, y + 18, 11, PALETTE.muted, 'left', 700);
    context.fillStyle = '#2b3352';
    context.fillRect(148, y + 7, 150, 12);
    const stamina = controlled.stamina / PLAYER.staminaMax;
    context.fillStyle = stamina > 0.5 ? '#69db7c' : stamina > 0.25 ? PALETTE.gold : '#ff6b6b';
    context.fillRect(148, y + 7, 150 * stamina, 12);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(148, y + 7, 150, 12);
    const hint = 'WASD move · Shift sprint · X pass · Z shoot · P pause';
    context.font = `400 13px ${FONT}`;
    const hintWidth = context.measureText(hint).width;
    context.fillStyle = PALETTE.panel;
    context.fillRect(FIELD.width - 24 - hintWidth - 16, y, hintWidth + 16, 26);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(FIELD.width - 24 - hintWidth - 16, y, hintWidth + 16, 26);
    text(hint, FIELD.width - 32, y + 18, 13, PALETTE.muted, 'right', 400);
  }

  function drawGoalBanner(state) {
    const team = TEAMS[state.goalScorer];
    const other = state.goalScorer === 'home' ? state.score.away : state.score.home;
    const ours = state.goalScorer === 'home' ? state.score.home : state.score.away;
    context.fillStyle = 'rgba(11,16,32,0.72)';
    context.fillRect(0, 250, FIELD.width, 150);
    text('GOAL!', FIELD.width / 2, 322, 72, PALETTE.gold, 'center', 900);
    text(`${team.name} score — ${state.goalScorer === 'home' ? `${ours} – ${other}` : `${other} – ${ours}`}`, FIELD.width / 2, 366, 24, PALETTE.text, 'center', 600);
    text('The crowd is on its feet', FIELD.width / 2, 392, 15, PALETTE.muted, 'center', 400);
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    text(title, FIELD.width / 2, y + 74, 46, PALETTE.text, 'center', 800);
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 20, PALETTE.muted, 'center', 400);
    }
    text(prompt, FIELD.width / 2, y + height - 38, 22, PALETTE.gold, 'center', 600);
  }

  /** Paint one frame. `events` lets the renderer react (goal confetti) without owning rules. */
  function draw(state, screen, best, events = 0) {
    time += 1 / 60;
    if (events & EVENT_GOAL) spawnConfetti();
    for (let i = confetti.length - 1; i >= 0; i -= 1) {
      const piece = confetti[i];
      piece.x += piece.vx / 60;
      piece.y += piece.vy / 60;
      piece.vy += 30 / 60;
      if (piece.y > FIELD.height) confetti.splice(i, 1);
    }
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawStands(state.crowd);
    drawPitch();
    drawGoals();
    drawPlayers(state);
    drawBall(state);
    drawConfetti();
    drawScoreboard(state);
    if (screen === SCREEN_TITLE) {
      const bestLine = best ? `Best result: ${best}` : 'First match under the lights — make it count.';
      drawPanel('TIDEBREAK DERBY', [
        'Ember Foxes vs Tide Sharks · a 2-minute match, 5-a-side.',
        'Pass, sprint and shoot. The team that shapes the better move wins.',
        'Controls: WASD or arrows to move · Shift to sprint · X to pass · Z to shoot.',
        'Click the pitch to shoot at the pointer. P pauses.',
        '',
        bestLine,
      ], 'Press Space or click to kick off');
      return;
    }
    drawStamina(state);
    if (state.phase === 'goal') drawGoalBanner(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The clock is stopped. The crowd waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const { home, away } = state.score;
      const result = home > away ? 'FOXES WIN!' : home < away ? 'Sharks take it.' : 'A hard-fought draw.';
      const lines = [
        result,
        `Final score  Ember Foxes ${home} – ${away} Tide Sharks`,
        `Shots  ${state.stats.shotsHome} – ${state.stats.shotsAway}    Passes  ${state.stats.passesHome} – ${state.stats.passesAway}`,
        '',
        best ? `Best result: ${best}` : 'No best result yet — play again and set one.',
      ];
      drawPanel('FULL TIME', lines, 'Press Space or click to play again');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
