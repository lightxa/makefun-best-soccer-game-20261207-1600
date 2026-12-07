// Frame painting: crowd, pitch, players, the ball and the penalty aim
// reticle, then the HUD. Nothing here mutates the match; it only reads it.

import { PITCH, VIEW, drawPitch } from './pitch.js';
import { CLUBS } from './teams.js';
import { ballDrawPos, ballSpeed } from './ball.js';
import { drawCrowd } from './crowd.js';
import { drawHud } from './hud.js';

function drawPlayer(ctx, p, isControlled, isCarrier) {
  const club = CLUBS[p.team];
  // Shadow on the grass.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 7, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // Selection ring for the player the human drives.
  if (isControlled) {
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(p.x - 6, p.y - 22);
    ctx.lineTo(p.x + 6, p.y - 22);
    ctx.lineTo(p.x, p.y - 15);
    ctx.closePath();
    ctx.fill();
  }
  if (isCarrier) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 13.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Kit: a shirt circle, trim ring, shorts arc and the shirt number.
  ctx.fillStyle = club.kit;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = club.kitTrim;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = club.shorts;
  ctx.beginPath();
  ctx.arc(p.x, p.y + 6, 6, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), p.x, p.y - 1);
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.dir) * 12, p.y + Math.sin(p.dir) * 12);
  ctx.lineTo(p.x + Math.cos(p.dir) * 17, p.y + Math.sin(p.dir) * 17);
  ctx.stroke();
}

function drawBall(ctx, ball) {
  const pos = ballDrawPos(ball);
  const speed = ballSpeed(ball);
  // A motion trail when the ball is travelling fast, so it reads at speed.
  if (speed > 320) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.px, ball.py);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  // Shadow stays on the grass; the ball lifts with its height.
  const shadowScale = Math.max(0.4, 1 - ball.z / 220);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + 3, 8 * shadowScale, 3.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1c2733';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 7, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1c2733';
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pos.x - 4.5, pos.y - 3, 1.4, 0, Math.PI * 2);
  ctx.arc(pos.x + 4.5, pos.y - 3, 1.4, 0, Math.PI * 2);
  ctx.arc(pos.x, pos.y + 5, 1.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawPenaltyAim(ctx, state) {
  const pen = state.pen;
  if (!pen || pen.stage !== 'aim') return;
  const team = pen.turn;
  const attackDir = team === 0 ? 1 : -1;
  const goalX = team === 0 ? PITCH.W : 0;
  const x = goalX - attackDir * 6;
  const y = pen.aimY;
  ctx.save();
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(x, y, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x - 22, y);
  ctx.lineTo(x + 22, y);
  ctx.moveTo(x, y - 22);
  ctx.lineTo(x, y + 22);
  ctx.stroke();
  ctx.restore();
}

export function drawGame(ctx, state) {
  ctx.fillStyle = '#0b1520';
  ctx.fillRect(0, 0, VIEW.W, VIEW.H);
  drawCrowd(ctx, state.crowd);
  ctx.save();
  ctx.translate(VIEW.OX, VIEW.OY);
  drawPitch(ctx);
  for (const p of state.players) {
    drawPlayer(ctx, p, p === state.controlled && !state.autopilot, state.ball.owner === p);
  }
  drawBall(ctx, state.ball);
  drawPenaltyAim(ctx, state);
  ctx.restore();
  drawHud(ctx, state);
}
