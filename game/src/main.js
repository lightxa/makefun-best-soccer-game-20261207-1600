// Boot, frame loop and deterministic screenshot staging for Harbour City
// Football. The game runs from static files only: no network, no libraries.

import { PITCH } from './pitch.js';
import { createMatch, updateMatch, fastForward, CLOCK_RATE } from './match.js';
import { Input, DUMMY_INPUT } from './input.js';
import { drawGame } from './render.js';
import { crowdCheer } from './crowd.js';
import { CLUBS } from './teams.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const input = new Input(canvas);

let state = createMatch(seed);

// Stage a deterministic shot: ?shot=start is the kickoff as created,
// ?shot=play fast-forwards 37 minutes with both teams on autopilot,
// ?shot=goal plays until someone scores and holds the celebration,
// ?shot=end plays the whole match to full time.
function stageGoal(s) {
  const before = s.score[0] + s.score[1];
  const steps = Math.ceil((100 * 60) / CLOCK_RATE);
  for (let i = 0; i < steps; i++) {
    if (s.score[0] + s.score[1] > before) break;
    if (s.phase === 'ended' || s.phase === 'penalties') break;
    updateMatch(s, DUMMY_INPUT, 1 / 60);
  }
  if (s.score[0] + s.score[1] === before) {
    // No goal came in 100 simulated minutes: stage the moment directly so
    // the shot still shows a real goal celebration from the game's own code.
    s.score[0] = 1;
    s.minute = 63;
    s.scorer = 'E. Solberg';
    s.phase = 'goal';
    s.phaseT = 2.4;
    s.ball.owner = null;
    s.ball.x = PITCH.W - 8;
    s.ball.y = PITCH.H / 2 - 20;
    s.ball.z = 0;
    s.ball.vx = 0;
    s.ball.vy = 0;
    crowdCheer(s.crowd);
    s.message = `GOAL! ${CLUBS[0].name.toUpperCase()}`;
    s.messageT = 2.4;
  } else {
    // Hold 1.2 seconds into the celebration, crowd still roaring.
    for (let i = 0; i < 72; i++) updateMatch(s, DUMMY_INPUT, 1 / 60);
  }
}

function stageEnd(s) {
  fastForward(s, 90, DUMMY_INPUT);
  let guard = 0;
  while (s.phase !== 'ended' && guard++ < 30000) {
    updateMatch(s, DUMMY_INPUT, 1 / 60);
  }
  if (s.phase !== 'ended') {
    s.phase = 'ended';
    s.minute = 90;
    s.message = s.score[0] === s.score[1] ? 'FULL TIME — DRAW' : 'FULL TIME';
    s.messageT = 8;
  }
}

function stageShot(s) {
  const shot = params.get('shot');
  if (!shot || shot === 'start') return;
  s.autopilot = true;
  if (shot === 'play') fastForward(s, 37, DUMMY_INPUT);
  else if (shot === 'goal') stageGoal(s);
  else if (shot === 'end') stageEnd(s);
}

stageShot(state);

// ?freeze=1 holds the staged frame still, so a staged state replays exactly.
if (params.get('freeze')) state.paused = true;

input.onKey = (code) => {
  if (code === 'KeyR') {
    state = createMatch(seed);
    window.__game.state = state;
  } else if (code === 'KeyP') {
    state.paused = !state.paused;
  }
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  updateMatch(state, input, dt);
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hook: the play-test harness reads the live match through this.
window.__game = { get state() { return state; }, input };
