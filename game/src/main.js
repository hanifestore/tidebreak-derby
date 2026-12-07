// Boot and the one loop: input is read every frame, the match advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The game
// moves between four screens: title, play, paused and full time.
//
// ?seed=N fixes the match. ?shot=start|play|end (with &seed=N) stages that scene instead of
// running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { createMatch, EVENT_GOAL, EVENT_KICK, EVENT_OVER, EVENT_PASS, EVENT_SAVE, EVENT_SHOT } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function resultText() {
  const { home, away } = match.state.score;
  const outcome = home > away ? 'Win' : home < away ? 'Loss' : 'Draw';
  return `${outcome} ${home}–${away}`;
}

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match.state, scene.screen, scene.best, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each goal.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    match.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Kick off. Ember Foxes against Tide Sharks.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const result = resultText();
    const previous = best;
    if (previous === '' || result.startsWith('Win') || (result.startsWith('Draw') && !previous.startsWith('Win'))) {
      best = result;
      saveBest(best);
    }
    announce(`Full time. Ember Foxes ${match.state.score.home}, Tide Sharks ${match.state.score.away}. ${result}.`);
  }

  function handleActions(actions) {
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step(actions, clicked) {
    const move = input.move();
    const shotInput = {
      x: move.x,
      y: move.y,
      sprint: input.sprinting(),
      pass: Boolean(actions & ACTION_PASS),
      shoot: false,
      shootX: undefined,
      shootY: undefined,
    };
    // Z shoots toward the pointer; a fresh click on the pitch does the same.
    if (actions & ACTION_SHOOT || clicked) {
      shotInput.shoot = true;
      shotInput.shootX = input.pointer.x;
      shotInput.shootY = input.pointer.y;
    }
    const stepEvents = match.step(STEP, shotInput);
    if (stepEvents & EVENT_GOAL) {
      audio.whistle('goal');
      audio.cheer();
      const scorer = match.state.goalScorer === 'home' ? 'Ember Foxes' : 'Tide Sharks';
      announce(`Goal! ${scorer} score. ${match.state.score.home} ${match.state.score.away}.`);
    } else if (stepEvents & EVENT_OVER) {
      audio.whistle('fulltime');
      endGame();
    } else if (stepEvents & EVENT_SHOT) {
      audio.kick();
    } else if (stepEvents & EVENT_PASS) {
      audio.pass();
    } else if (stepEvents & EVENT_SAVE) {
      announce('Saved by the keeper!');
    } else if (stepEvents & EVENT_KICK) {
      audio.kick();
    }
    return stepEvents;
  }

  let prevPointerDown = false;

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // One take of the queued presses per frame, shared by the screen changes and the play.
    const actions = input.takeActions();
    const clicked = input.pointer.down && !prevPointerDown;
    prevPointerDown = input.pointer.down;
    handleActions(actions);
    let events = 0;
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        events |= step(actions, clicked);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match.state, screen, best, events);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Tidebreak Derby. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
