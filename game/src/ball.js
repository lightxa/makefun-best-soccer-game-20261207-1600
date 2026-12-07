// The ball: a point on the pitch with a height above it. A shot lifts the ball
// (z, with gravity), a pass rolls it, and the shadow on the grass is what
// tells the eye where it really is.

import { PITCH } from './pitch.js';
import { clamp } from './rng.js';

export const BALL_R = 7;
const GRAVITY = 900;
const ROLL_FRICTION = 1.55;
const AIR_DRAG = 0.35;

export function createBall() {
  return {
    x: PITCH.W / 2,
    y: PITCH.H / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    px: PITCH.W / 2,
    py: PITCH.H / 2,
    owner: null,
    lastTouch: null,
    trapT: 0,
  };
}

// Strike the ball from (fromX, fromY) toward (tx, ty). Speed is px/s on the
// ground, lift is the upward velocity that makes a shot rise.
export function kickBall(ball, fromX, fromY, tx, ty, speed, lift, kicker) {
  const dx = tx - fromX;
  const dy = ty - fromY;
  const len = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = lift;
  ball.owner = null;
  ball.lastTouch = kicker;
  ball.trapT = 0.18;
}

export function updateBall(ball, dt) {
  ball.px = ball.x;
  ball.py = ball.y;
  if (ball.owner) {
    // Dribbled at the carrier's feet, a touch ahead of them.
    const o = ball.owner;
    ball.x = o.x + Math.cos(o.dir) * 15;
    ball.y = o.y + Math.sin(o.dir) * 15;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    return;
  }
  if (ball.trapT > 0) ball.trapT -= dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  const drag = Math.exp(-(ball.z > 0 ? AIR_DRAG : ROLL_FRICTION) * dt);
  ball.vx *= drag;
  ball.vy *= drag;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= GRAVITY * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = ball.vz < -140 ? -ball.vz * 0.45 : 0;
    }
  }
  ball.x = clamp(ball.x, -PITCH.GOAL_DEPTH - 4, PITCH.W + PITCH.GOAL_DEPTH + 4);
  ball.y = clamp(ball.y, -4, PITCH.H + 4);
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

// Where the ball appears on screen: lifted by its height above the grass.
export function ballDrawPos(ball) {
  return { x: ball.x, y: ball.y - ball.z * 1.15, shadow: ball.z };
}
