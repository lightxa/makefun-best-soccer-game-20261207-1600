// Team AI: pressing, passing, shooting, positioning and goalkeeping. The home
// team's carrier is driven by the player (or by this same AI in autopilot
// staging); everyone else thinks here, every decision drawn from the seeded
// stream so staged matches replay exactly.

import { PITCH, goalCenter, ownGoalCenter } from './pitch.js';
import { clamp, dist, range } from './rng.js';
import { kickBall, ballSpeed } from './ball.js';

export function nearestTo(players, x, y, team, exclude) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p === exclude) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

export function nearestOpponent(state, p) {
  return nearestTo(state.players, p.x, p.y, 1 - p.team, null);
}

// Walk a player toward a point. Sprinting costs stamina, a tired player is
// slower, and a ball carrier dribbles a touch slower than a free runner.
export function moveToward(state, p, tx, ty, dt, wantSprint) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) {
    p.vx = 0;
    p.vy = 0;
    p.sprinting = false;
    return;
  }
  const canSprint = wantSprint && p.stamina > 5;
  p.sprinting = canSprint;
  const tired = 0.72 + 0.28 * (p.stamina / 100);
  const carrying = state.ball.owner === p;
  const speed = p.speed * (canSprint ? 1.42 : 1) * tired * (carrying ? 0.92 : 1);
  p.vx = (dx / d) * speed;
  p.vy = (dy / d) * speed;
  p.x = clamp(p.x + p.vx * dt, 8, PITCH.W - 8);
  p.y = clamp(p.y + p.vy * dt, 8, PITCH.H - 8);
  p.dir = Math.atan2(p.vy, p.vx);
}

// The best team-mate to pass to: forward progress, space around them, and a
// short pass over a long hopeful one.
export function bestPassTarget(state, carrier, toward) {
  const rng = state.rng;
  let best = null;
  let bestScore = -Infinity;
  const attackDir = carrier.team === 0 ? 1 : -1;
  for (const mate of state.players) {
    if (mate.team !== carrier.team || mate === carrier) continue;
    const d = dist(carrier.x, carrier.y, mate.x, mate.y);
    if (d < 26 || d > 460) continue;
    const forward = (mate.x - carrier.x) * attackDir;
    const opp = nearestOpponent(state, mate);
    const openness = opp ? dist(mate.x, mate.y, opp.x, opp.y) : 120;
    let score = forward * 1.6 - d * 0.35 + Math.min(openness, 120) * 1.1;
    if (mate.role === 'GK') score -= 120;
    if (toward) score -= dist(mate.x, mate.y, toward.x, toward.y) * 0.9;
    score += rng() * 24;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function passBall(state, carrier, toward) {
  const target = bestPassTarget(state, carrier, toward);
  if (!target) return false;
  const lead = 0.28;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const d = dist(carrier.x, carrier.y, tx, ty);
  const speed = clamp(360 + d * 0.6, 400, 660);
  kickBall(state.ball, carrier.x, carrier.y, tx, ty, speed, 0, carrier);
  state.stats.passes[carrier.team]++;
  carrier.kickT = 0.25;
  return true;
}

export function shootBall(state, carrier, aimY) {
  const goal = goalCenter(carrier.team);
  const rng = state.rng;
  const y = aimY !== undefined
    ? clamp(aimY, PITCH.H / 2 - PITCH.GOAL_HALF + 8, PITCH.H / 2 + PITCH.GOAL_HALF - 8)
    : PITCH.H / 2 + (rng() < 0.5 ? -1 : 1) * (PITCH.GOAL_HALF - 14);
  const speed = 780 + rng() * 60;
  const lift = 240 + rng() * 150;
  kickBall(state.ball, carrier.x, carrier.y, goal.x, y, speed, lift, carrier);
  state.stats.shots[carrier.team]++;
  carrier.kickT = 0.3;
}

// What the carrier does with the ball: shoot when close, pass when pressed,
// otherwise dribble at the goal and steer away from the nearest defender.
function decideCarrier(state, carrier, dt) {
  const rng = state.rng;
  const goal = goalCenter(carrier.team);
  const dGoal = dist(carrier.x, carrier.y, goal.x, goal.y);
  const opp = nearestOpponent(state, carrier);
  const pressed = opp && dist(carrier.x, carrier.y, opp.x, opp.y) < 34;
  carrier.decisionT -= dt;
  if (carrier.decisionT > 0) {
    dribbleTowardGoal(state, carrier, dt);
    return;
  }
  carrier.decisionT = 0.22 + rng() * 0.15;
  if (dGoal < 300 && (rng() < 0.55 || dGoal < 165)) {
    shootBall(state, carrier);
    return;
  }
  if (pressed && rng() < 0.65) {
    if (passBall(state, carrier, null)) return;
  }
  if (carrier.kickT <= 0 && rng() < 0.12) {
    if (passBall(state, carrier, null)) return;
  }
  dribbleTowardGoal(state, carrier, dt);
}

function dribbleTowardGoal(state, carrier, dt) {
  const goal = goalCenter(carrier.team);
  const opp = nearestOpponent(state, carrier);
  let tx = goal.x;
  let ty = goal.y;
  if (opp) {
    // Steer away from the defender closing in.
    const away = Math.atan2(carrier.y - opp.y, carrier.x - opp.x);
    tx = carrier.x + Math.cos(away) * 90 + (goal.x - carrier.x) * 0.4;
    ty = carrier.y + Math.sin(away) * 90 + (goal.y - carrier.y) * 0.4;
  }
  moveToward(state, carrier, tx, clamp(ty, 30, PITCH.H - 30), dt, true);
}

// Where an outfield player should stand when their team has the ball, when
// the other team has it, and when it is loose.
function shapeTarget(state, p) {
  const ball = state.ball;
  const attackDir = p.team === 0 ? 1 : -1;
  const hasBall = ball.owner && ball.owner.team === p.team;
  const loose = !ball.owner;
  if (loose) {
    const nearest = nearestTo(state.players, ball.x, ball.y, p.team, null);
    if (nearest === p) return { x: ball.x, y: ball.y, sprint: true };
    return { x: p.homeX + (ball.x - p.homeX) * 0.3, y: p.homeY + (ball.y - p.homeY) * 0.3, sprint: false };
  }
  if (hasBall) {
    const ahead = p.role === 'FW' ? 130 : p.role === 'MF' ? 60 : 10;
    let tx = p.homeX + (ball.x - p.homeX) * 0.35 + ahead * attackDir;
    let ty = p.homeY + (ball.y - p.homeY) * 0.35;
    if (p.role === 'DF') {
      const backLine = attackDir === 1 ? ball.x - 60 : ball.x + 60;
      tx = attackDir === 1 ? Math.min(tx, backLine) : Math.max(tx, backLine);
    }
    return { x: clamp(tx, 20, PITCH.W - 20), y: clamp(ty, 20, PITCH.H - 20), sprint: false };
  }
  // Defending: the two nearest outfield players press, the rest drop goal-side.
  const carrier = ball.owner;
  const pressers = [...state.players]
    .filter((q) => q.team === p.team && q.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, carrier.x, carrier.y) - dist(b.x, b.y, carrier.x, carrier.y))
    .slice(0, 2);
  if (pressers.includes(p)) {
    return { x: carrier.x + carrier.vx * 0.15, y: carrier.y + carrier.vy * 0.15, sprint: true };
  }
  const own = ownGoalCenter(p.team);
  return {
    x: clamp(p.homeX + (own.x - p.homeX) * 0.22, 20, PITCH.W - 20),
    y: clamp(p.homeY + (ball.y - p.homeY) * 0.3, 20, PITCH.H - 20),
    sprint: false,
  };
}

function updateGoalkeeper(state, p, dt) {
  const ball = state.ball;
  const own = ownGoalCenter(p.team);
  const dir = p.team === 0 ? 1 : -1;
  const lineX = own.x + dir * 30;
  // A shot flying at the goal: dive for where it will cross the line.
  if (!ball.owner && ballSpeed(ball) > 380) {
    const towardGoal = (p.team === 0 && ball.vx < 0) || (p.team === 1 && ball.vx > 0);
    const closing = dist(ball.x, ball.y, own.x, own.y) < 420;
    if (towardGoal && closing && Math.abs(ball.vx) > 60) {
      const t = (own.x - ball.x) / ball.vx;
      const crossY = ball.y + ball.vy * t;
      moveToward(state, p, lineX, clamp(crossY, PITCH.H / 2 - 75, PITCH.H / 2 + 75), dt, true);
      return;
    }
  }
  const ty = clamp(ball.y, PITCH.H / 2 - 70, PITCH.H / 2 + 70);
  moveToward(state, p, lineX, ty, dt, false);
}

// One AI brain tick for a player the human is not driving.
export function updateAIPlayer(state, p, dt) {
  if (p.role === 'GK') {
    updateGoalkeeper(state, p, dt);
    return;
  }
  if (state.ball.owner === p) {
    decideCarrier(state, p, dt);
    return;
  }
  const t = shapeTarget(state, p);
  moveToward(state, p, t.x, t.y, dt, t.sprint);
}

// A defender close to the carrier can win the ball. Pressing (sprinting at
// the carrier) wins it far more often than standing off.
export function tryTackles(state, dt) {
  const ball = state.ball;
  const carrier = ball.owner;
  if (!carrier) return;
  for (const p of state.players) {
    if (p.team === carrier.team || p.role === 'GK') continue;
    if (dist(p.x, p.y, carrier.x, carrier.y) > 17) continue;
    const rate = p.pressing ? 2.1 : 0.85;
    if (state.rng() < rate * dt) {
      ball.owner = p;
      ball.trapT = 0.3;
      ball.lastTouch = p;
      p.kickT = 0.2;
      return;
    }
  }
}

// A loose ball is trapped by the first player close enough to reach it.
export function tryTraps(state) {
  const ball = state.ball;
  if (ball.owner || ball.trapT > 0) return;
  if (ballSpeed(ball) > 560 || ball.z > 26) return;
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < 15 && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    ball.owner = best;
    ball.lastTouch = best;
  }
}
