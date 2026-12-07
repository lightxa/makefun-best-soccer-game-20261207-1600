// The match itself: clock, halves, goals, restarts, extra time and the
// penalty shootout. One state object carries the whole match; updateMatch
// advances it by one frame, and the renderers only read it.

import { PITCH, VIEW } from './pitch.js';
import { CLUBS, makeTeam } from './teams.js';
import { createBall, updateBall, ballSpeed } from './ball.js';
import { clamp, range } from './rng.js';
import { mulberry32 } from './rng.js';
import {
  nearestTo, moveToward, passBall, shootBall,
  updateAIPlayer, tryTackles, tryTraps,
} from './ai.js';
import { createCrowd, crowdCheer, updateCrowd } from './crowd.js';

export const CLOCK_RATE = 0.75; // game minutes per real second: 90 minutes in 2 minutes
const HALF_MIN = 45;
const FULL_MIN = 90;
const ET_MIN = 105;

export function createMatch(seed) {
  const rng = mulberry32(seed);
  const players = [...makeTeam(0), ...makeTeam(1)];
  const state = {
    seed,
    rng,
    time: 0,
    minute: 0,
    phase: 'kickoff',
    phaseT: 1.6,
    half: 1,
    score: [0, 0],
    players,
    ball: createBall(),
    controlled: null,
    autopilot: false,
    switchT: 0,
    message: 'KICK OFF',
    messageT: 2.2,
    scorer: null,
    stats: { shots: [0, 0], passes: [0, 0], possession: [0, 0] },
    crowd: createCrowd(rng),
    pen: null,
    winner: null,
    paused: false,
    et: false,
    prevPass: false,
    prevShoot: false,
  };
  resetKickoff(state, 0);
  return state;
}

export function halfLabel(state) {
  if (state.phase === 'penalties') return 'PENALTIES';
  if (state.phase === 'ended' || state.phase === 'fulltime') return 'FULL TIME';
  if (state.minute >= FULL_MIN) return 'EXTRA TIME';
  return state.half === 1 ? '1ST HALF' : '2ND HALF';
}

function setMessage(state, text, dur) {
  state.message = text;
  state.messageT = dur;
}

function resetPositions(state) {
  for (const p of state.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.dir = p.team === 0 ? 0 : Math.PI;
    p.decisionT = 0;
    p.kickT = 0;
  }
}

// A kickoff for `team`: formation spots, ball at the centre, a forward on it.
export function resetKickoff(state, team) {
  resetPositions(state);
  const ball = state.ball;
  ball.x = PITCH.W / 2;
  ball.y = PITCH.H / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  const forward = state.players.find((p) => p.team === team && p.num === 10);
  ball.owner = forward;
  ball.lastTouch = forward;
  ball.trapT = 0.3;
  state.controlled = forward;
  state.phase = 'kickoff';
  state.phaseT = 1.6;
}

function scoreGoal(state, team) {
  state.score[team]++;
  const scorer = state.ball.lastTouch;
  state.scorer = scorer ? scorer.name : null;
  state.phase = 'goal';
  state.phaseT = 3.0;
  crowdCheer(state.crowd);
  setMessage(state, `GOAL! ${CLUBS[team].name.toUpperCase()}`, 3.0);
}

// Ball out of play: throw-in, corner or goal kick, then a short restart.
function handleOutOfBounds(state) {
  const ball = state.ball;
  const last = ball.lastTouch;
  const lastTeam = last ? last.team : 0;
  let team;
  let spot;
  if (ball.x <= 0 || ball.x >= PITCH.W) {
    const inMouth = Math.abs(ball.y - PITCH.H / 2) < PITCH.GOAL_HALF && ball.z < 26;
    if (inMouth) {
      scoreGoal(state, ball.x <= 0 ? 1 : 0);
      return;
    }
    const attacker = ball.x <= 0 ? 1 : 0;
    team = lastTeam === attacker ? 1 - attacker : attacker;
    spot = {
      x: ball.x <= 0 ? 30 : PITCH.W - 30,
      y: clamp(ball.y, 40, PITCH.H - 40),
    };
    if (lastTeam === attacker) {
      setMessage(state, 'GOAL KICK', 1.2);
    } else {
      setMessage(state, 'CORNER', 1.2);
    }
  } else {
    team = 1 - lastTeam;
    spot = {
      x: clamp(ball.x, 30, PITCH.W - 30),
      y: ball.y <= 0 ? 12 : PITCH.H - 12,
    };
    setMessage(state, 'THROW-IN', 1.2);
  }
  restartWithBall(state, team, spot.x, spot.y);
}

function restartWithBall(state, team, x, y) {
  const ball = state.ball;
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  const taker = nearestTo(state.players, x, y, team, null);
  taker.x = clamp(x + (team === 0 ? -18 : 18), 10, PITCH.W - 10);
  taker.y = clamp(y, 10, PITCH.H - 10);
  ball.owner = taker;
  ball.lastTouch = taker;
  ball.trapT = 0.4;
  if (!state.autopilot && team === 0) state.controlled = taker;
  state.phase = 'restart';
  state.phaseT = 1.0;
}

function pickControlled(state) {
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 0) {
    state.controlled = ball.owner;
    return;
  }
  state.controlled = nearestTo(state.players, ball.x, ball.y, 0, null);
}

function updatePlayers(state, input, dt) {
  const ball = state.ball;
  // Stamina: sprinting drains it, everything else lets it recover.
  for (const p of state.players) {
    if (p.sprinting) p.stamina = clamp(p.stamina - 14 * dt, 0, 100);
    else p.stamina = clamp(p.stamina + (p.vx !== 0 || p.vy !== 0 ? 5 : 8) * dt, 0, 100);
    if (p.kickT > 0) p.kickT -= dt;
  }
  if (ball.owner) state.stats.possession[ball.owner.team] += dt;

  // The human drives the nearest Mariner to the ball.
  if (!state.autopilot && state.phase === 'play') {
    state.switchT -= dt;
    if (state.switchT <= 0) {
      pickControlled(state);
      state.switchT = 0.4;
    }
    const c = state.controlled;
    if (c && ball.owner !== c) {
      const axis = input.moveAxis();
      if (axis.x !== 0 || axis.y !== 0) {
        moveToward(state, c, c.x + axis.x * 100, c.y + axis.y * 100, dt, input.sprinting());
      } else {
        c.vx = 0;
        c.vy = 0;
        c.sprinting = false;
      }
      c.pressing = input.sprinting();
    } else if (c && ball.owner === c) {
      const axis = input.moveAxis();
      if (axis.x !== 0 || axis.y !== 0) {
        moveToward(state, c, c.x + axis.x * 100, c.y + axis.y * 100, dt, input.sprinting());
      } else {
        c.vx = 0;
        c.vy = 0;
        c.sprinting = false;
        c.dir = c.team === 0 ? 0 : Math.PI;
      }
      // Pass on X or a click, shoot on Space, aimed with the mouse.
      const passDown = input.isDown('KeyX');
      if (passDown && !state.prevPass) {
        passBall(state, c, null);
      }
      state.prevPass = passDown;
      const click = input.takeClick();
      if (click) {
        passBall(state, c, { x: click.x - VIEW.OX, y: click.y - VIEW.OY });
      }
      const shootDown = input.isDown('Space');
      if (shootDown && !state.prevShoot) {
        const mx = input.mouse.x - VIEW.OX;
        const my = input.mouse.y - VIEW.OY;
        const aimY = mx > PITCH.W * 0.6 && input.mouse.inside ? my : undefined;
        shootBall(state, c, aimY);
      }
      state.prevShoot = shootDown;
    }
  }

  for (const p of state.players) {
    if (!state.autopilot && p === state.controlled && state.phase === 'play') continue;
    if (state.phase === 'play') updateAIPlayer(state, p, dt);
    else {
      p.vx = 0;
      p.vy = 0;
      p.sprinting = false;
    }
  }
  tryTackles(state, dt);
}

// ---- penalties -----------------------------------------------------------

function setupPenaltyKick(state) {
  const pen = state.pen;
  const team = pen.turn;
  const attackDir = team === 0 ? 1 : -1;
  const spotX = team === 0 ? PITCH.W - PITCH.SPOT_DIST : PITCH.SPOT_DIST;
  const ball = state.ball;
  ball.x = spotX;
  ball.y = PITCH.H / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  const shooter = state.players.find((p) => p.team === team && p.num === 10);
  shooter.x = spotX - attackDir * 42;
  shooter.y = PITCH.H / 2 + 6;
  shooter.dir = attackDir === 1 ? 0 : Math.PI;
  pen.shooter = shooter;
  const gk = state.players.find((p) => p.team === 1 - team && p.role === 'GK');
  const goalX = team === 0 ? PITCH.W : 0;
  gk.x = goalX + (team === 0 ? -26 : 26);
  gk.y = PITCH.H / 2;
  pen.gk = gk;
  pen.gkY = PITCH.H / 2;
  // Everyone else watches from outside the box.
  for (const p of state.players) {
    if (p === shooter || p === gk) continue;
    p.x = clamp(spotX - attackDir * 260 + (p.num % 3) * 24, 40, PITCH.W - 40);
    p.y = 90 + ((p.num * 53 + p.team * 31) % 500);
    p.vx = 0;
    p.vy = 0;
  }
  pen.stage = 'aim';
  pen.timer = 0;
  pen.aimY = PITCH.H / 2;
  pen.result = null;
}

export function startPenalties(state) {
  state.phase = 'penalties';
  state.pen = {
    round: 1,
    turn: 0,
    kicks: [[], []],
    stage: 'aim',
    timer: 0,
    aimY: PITCH.H / 2,
    shooter: null,
    gk: null,
    gkY: PITCH.H / 2,
    result: null,
    winner: null,
  };
  setMessage(state, 'PENALTY SHOOTOUT', 2.5);
  setupPenaltyKick(state);
}

function penGoals(kicks) {
  return kicks.filter((k) => k === 'goal').length;
}

function penDecided(pen) {
  const g0 = penGoals(pen.kicks[0]);
  const g1 = penGoals(pen.kicks[1]);
  const n0 = pen.kicks[0].length;
  const n1 = pen.kicks[1].length;
  if (n0 === n1) {
    if (n0 >= 5 && g0 !== g1) return g0 > g1 ? 0 : 1;
    if (n0 < 5) {
      if (g0 > g1 + (5 - n1)) return 0;
      if (g1 > g0 + (5 - n0)) return 1;
    }
  } else if (n0 === n1 + 1) {
    if (g0 > g1 + (5 - n1)) return 0;
    if (g1 > g0 + (5 - n0)) return 1;
  }
  return null;
}

function resolvePenalty(state, aimY) {
  const pen = state.pen;
  const rng = state.rng;
  const team = pen.turn;
  const attackDir = team === 0 ? 1 : -1;
  pen.gkY = PITCH.H / 2 + range(rng, -72, 72);
  pen.gk.y = pen.gkY;
  const inMouth = Math.abs(aimY - PITCH.H / 2) < PITCH.GOAL_HALF - 4;
  const saved = inMouth && Math.abs(pen.gkY - aimY) < 38;
  pen.result = !inMouth ? 'miss' : saved ? 'save' : 'goal';
  pen.kicks[team].push(pen.result);
  const ball = state.ball;
  if (pen.result === 'goal') {
    ball.vx = attackDir * 620;
    ball.vy = (aimY - PITCH.H / 2) * 2.2;
    ball.vz = 60;
    crowdCheer(state.crowd);
    setMessage(state, `${CLUBS[team].short} SCORES`, 1.4);
  } else if (pen.result === 'save') {
    ball.vx = -attackDir * 320;
    ball.vy = (aimY - pen.gkY) * 5;
    ball.vz = 120;
    setMessage(state, 'SAVED!', 1.4);
  } else {
    ball.vx = attackDir * 640;
    ball.vy = (aimY - PITCH.H / 2) * 6;
    ball.vz = 40;
    setMessage(state, 'WIDE!', 1.4);
  }
  pen.stage = 'flight';
  pen.timer = 0;
}

function nextPenaltyKick(state) {
  const pen = state.pen;
  const winner = penDecided(pen);
  if (winner !== null) {
    pen.winner = winner;
    state.winner = winner;
    state.phase = 'ended';
    const g0 = penGoals(pen.kicks[0]);
    const g1 = penGoals(pen.kicks[1]);
    setMessage(
      state,
      `${CLUBS[winner].name.toUpperCase()} WIN ON PENALTIES ${g0}-${g1}`,
      8,
    );
    return;
  }
  if (pen.turn === 0) pen.turn = 1;
  else {
    pen.turn = 0;
    pen.round++;
  }
  setupPenaltyKick(state);
}

function updatePenalties(state, input, dt) {
  const pen = state.pen;
  if (!pen) return;
  if (pen.stage === 'aim') {
    if (pen.turn === 0 && !state.autopilot) {
      const my = input.mouse.y - VIEW.OY;
      if (input.mouse.inside) pen.aimY = clamp(my, PITCH.H / 2 - 95, PITCH.H / 2 + 95);
      if (input.isDown('ArrowUp')) pen.aimY = clamp(pen.aimY - 260 * dt, PITCH.H / 2 - 95, PITCH.H / 2 + 95);
      if (input.isDown('ArrowDown')) pen.aimY = clamp(pen.aimY + 260 * dt, PITCH.H / 2 - 95, PITCH.H / 2 + 95);
      const click = input.takeClick();
      const shootDown = input.isDown('Space');
      if (click || (shootDown && !state.prevShoot)) resolvePenalty(state, pen.aimY);
      state.prevShoot = shootDown;
    } else {
      pen.timer += dt;
      if (pen.timer > 1.0) {
        resolvePenalty(state, PITCH.H / 2 + range(state.rng, -58, 58));
      }
    }
  } else if (pen.stage === 'flight') {
    updateBall(state.ball, dt);
    pen.timer += dt;
    if (pen.timer > 0.9) {
      pen.stage = 'result';
      pen.timer = 0;
    }
  } else {
    pen.timer += dt;
    if (pen.timer > 1.2) nextPenaltyKick(state);
  }
}

// ---- main update ---------------------------------------------------------

export function updateMatch(state, input, dt) {
  if (state.paused) return;
  state.time += dt;
  updateCrowd(state.crowd, dt);
  if (state.messageT > 0) state.messageT -= dt;

  switch (state.phase) {
    case 'kickoff':
    case 'restart':
      state.phaseT -= dt;
      if (state.phaseT <= 0) state.phase = 'play';
      break;
    case 'play': {
      state.minute += dt * CLOCK_RATE;
      updatePlayers(state, input, dt);
      updateBall(state.ball, dt);
      tryTraps(state);
      const b = state.ball;
      if (!b.owner && (b.x <= 0 || b.x >= PITCH.W || b.y <= 0 || b.y >= PITCH.H)) {
        handleOutOfBounds(state);
      }
      if (state.phase !== 'play') break;
      if (state.half === 1 && state.minute >= HALF_MIN) {
        state.phase = 'halftime';
        state.phaseT = 3.5;
        setMessage(state, 'HALF TIME', 3.5);
      } else if (!state.et && state.minute >= FULL_MIN) {
        if (state.score[0] !== state.score[1]) {
          state.phase = 'fulltime';
          state.phaseT = 4;
          setMessage(state, 'FULL TIME', 4);
        } else {
          state.et = true;
          setMessage(state, 'EXTRA TIME', 2.5);
        }
      } else if (state.et && state.minute >= ET_MIN) {
        if (state.score[0] !== state.score[1]) {
          state.phase = 'fulltime';
          state.phaseT = 4;
          setMessage(state, 'FULL TIME', 4);
        } else {
          startPenalties(state);
        }
      }
      break;
    }
    case 'goal':
      state.phaseT -= dt;
      updateBall(state.ball, dt);
      if (state.phaseT <= 0) {
        const lastScored = state.ball.lastTouch ? state.ball.lastTouch.team : 0;
        resetKickoff(state, 1 - lastScored);
      }
      break;
    case 'halftime':
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.half = 2;
        resetKickoff(state, 1);
        setMessage(state, 'SECOND HALF', 2);
      }
      break;
    case 'fulltime':
      state.phaseT -= dt;
      if (state.phaseT <= 0) {
        state.phase = 'ended';
        const w = state.score[0] > state.score[1] ? 0 : state.score[0] < state.score[1] ? 1 : null;
        state.winner = w;
        setMessage(
          state,
          w === null ? 'FULL TIME — DRAW' : `FULL TIME — ${CLUBS[w].name.toUpperCase()} WIN`,
          8,
        );
      }
      break;
    case 'penalties':
      updatePenalties(state, input, dt);
      break;
    case 'ended':
      break;
  }
}

// Run the match forward until the clock has advanced `minutes` of game time,
// at fixed steps. Phases that stop the clock (goals, kickoffs, restarts)
// consume steps without advancing it, so the loop is driven by the clock,
// not by a step count. Used to stage deterministic screenshots; the AI
// plays both teams.
export function fastForward(state, minutes, input) {
  state.autopilot = true;
  const target = state.minute + minutes;
  let guard = 0;
  while (state.minute < target && guard++ < 400000) {
    if (state.phase === 'ended' || state.phase === 'penalties') break;
    updateMatch(state, input, 1 / 60);
  }
}
