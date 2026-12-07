// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The pitch itself, inside the stands and the scoreboard strip. */
export const PITCH = { left: 56, top: 92, right: 1224, bottom: 668 };
export const GOAL = { halfWidth: 52, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match lasts this many real seconds; the match clock runs 0:00 to 90:00 across it. */
export const MATCH_SECONDS = 120;
export const MATCH_MINUTES = 90;

/** Seconds the GOAL! banner holds the game after a goal, before the kickoff. */
export const GOAL_PAUSE = 2.2;

export const PLAYER = {
  radius: 13,
  walkSpeed: 235,
  sprintSpeed: 325,
  accel: 2600,
  /** Seconds of sprint in the tank; drains while sprinting, refills while not. */
  staminaMax: 100,
  staminaDrain: 34,
  staminaRegen: 22,
  /** How close a player must be to take a loose ball. */
  trapRadius: 26,
  /** Seconds after a tackle before the same player can steal again. */
  tackleCooldown: 0.9,
  /** Seconds after receiving the ball during which a player cannot be tackled. */
  firstTouchProtect: 0.6,
};

export const BALL = {
  radius: 8,
  friction: 0.55,
  stopSpeed: 12,
  passSpeed: 620,
  shootSpeed: 780,
  dribbleOffset: 20,
  /** A loose ball slower than this can be trapped. */
  trapSpeed: 500,
};

export const TEAMS = {
  home: { name: 'Ember Foxes', short: 'FOX', kit: '#e8590c', trim: '#ffd43b', keeper: '#f8f9fa' },
  away: { name: 'Tide Sharks', short: 'SHK', kit: '#0ca678', trim: '#99e9f2', keeper: '#ffe066' },
};

export const PALETTE = {
  backdrop: '#0b1020',
  stand: '#141a2e',
  standEdge: '#1f2742',
  grassA: '#2f9e44',
  grassB: '#2b8a3e',
  line: 'rgba(255,255,255,0.92)',
  goalNet: 'rgba(255,255,255,0.85)',
  panel: '#101527',
  panelEdge: '#2b3352',
  text: '#f1f3f5',
  muted: '#adb5bd',
  gold: '#ffd43b',
  crowdA: '#ff6b6b',
  crowdB: '#4dabf7',
  crowdC: '#ffd43b',
  crowdD: '#f8f9fa',
  ball: '#f8f9fa',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'tidebreak-derby.best';
