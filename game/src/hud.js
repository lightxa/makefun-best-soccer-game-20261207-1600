// The broadcast overlay: scoreboard and clock, stamina of the player in
// possession, penalty tallies, match stats and the big centre messages.

import { PITCH, VIEW } from './pitch.js';
import { CLUBS, LEAGUE } from './teams.js';
import { halfLabel } from './match.js';
import { clamp } from './rng.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function clockText(state) {
  const m = Math.floor(state.minute);
  const s = Math.floor((state.minute - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function drawScoreboard(ctx, state) {
  const w = 470;
  const h = 58;
  const x = (VIEW.W - w) / 2;
  const y = 4;
  ctx.fillStyle = 'rgba(8,18,30,0.94)';
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText(LEAGUE.toUpperCase(), VIEW.W / 2, y + 10);
  // Team abbreviations in their kit colours.
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = CLUBS[0].kit;
  ctx.textAlign = 'right';
  ctx.fillText(CLUBS[0].short, VIEW.W / 2 - 62, y + 34);
  ctx.fillStyle = CLUBS[1].kit;
  ctx.textAlign = 'left';
  ctx.fillText(CLUBS[1].short, VIEW.W / 2 + 62, y + 34);
  // Score and clock.
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`${state.score[0]} - ${state.score[1]}`, VIEW.W / 2, y + 33);
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#ffd23f';
  ctx.textAlign = 'right';
  ctx.fillText(clockText(state), x + w - 14, y + 34);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(halfLabel(state), x + 14, y + 34);
}

function drawStamina(ctx, state) {
  const c = state.controlled;
  if (!c || state.autopilot) return;
  const x = 16;
  const y = VIEW.H - 46;
  ctx.fillStyle = 'rgba(8,18,30,0.85)';
  roundRect(ctx, x - 6, y - 8, 250, 40, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${c.num} ${c.name}  •  ${CLUBS[c.team].name}`, x, y + 2);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = 'bold 9px sans-serif';
  ctx.fillText('STAMINA', x, y + 18);
  const bw = 150;
  ctx.fillStyle = 'rgba(255,255,255,0.2)';
  ctx.fillRect(x + 62, y + 12, bw, 9);
  const frac = clamp(c.stamina / 100, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#37c978' : frac > 0.25 ? '#ffd23f' : '#e5484d';
  ctx.fillRect(x + 62, y + 12, bw * frac, 9);
}

function drawControlsHint(ctx) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('WASD move  •  X pass  •  Click pass  •  SPACE shoot  •  SHIFT sprint  •  R restart', VIEW.W - 16, VIEW.H - 20);
}

function drawPenaltyTally(ctx, state) {
  const pen = state.pen;
  if (!pen) return;
  const y = 74;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 12px sans-serif';
  for (let t = 0; t < 2; t++) {
    ctx.fillStyle = CLUBS[t].kit;
    ctx.fillText(CLUBS[t].short, VIEW.W / 2 - 120 + t * 240, y);
    pen.kicks[t].forEach((k, i) => {
      ctx.fillStyle = k === 'goal' ? '#37c978' : '#e5484d';
      ctx.beginPath();
      ctx.arc(VIEW.W / 2 - 96 + t * 240 + i * 18, y, 6, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (pen.stage === 'aim') {
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(
      pen.turn === 0 ? 'YOUR KICK: aim with the mouse, click or SPACE to shoot' : 'ROVERS TO KICK…',
      VIEW.W / 2,
      y + 22,
    );
  }
}

function drawStats(ctx, state) {
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `Shots ${state.stats.shots[0]}-${state.stats.shots[1]}   •   Passes ${state.stats.passes[0]}-${state.stats.passes[1]}`,
    VIEW.W / 2,
    VIEW.H - 20,
  );
}

function drawMessage(ctx, state) {
  if (state.messageT <= 0 || !state.message) return;
  const isGoal = state.message.startsWith('GOAL');
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 46px sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 12;
  ctx.fillStyle = isGoal ? '#ffd23f' : '#ffffff';
  ctx.fillText(state.message, VIEW.W / 2, 300);
  ctx.restore();
  if (state.scorer && state.phase === 'goal') {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Scorer: ${state.scorer}`, VIEW.W / 2, 336);
  }
}

function drawEndPanel(ctx, state) {
  if (state.phase !== 'ended') return;
  ctx.fillStyle = 'rgba(8,18,30,0.88)';
  roundRect(ctx, VIEW.W / 2 - 260, 380, 520, 130, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('FULL TIME', VIEW.W / 2, 414);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(
    `${CLUBS[0].name} ${state.score[0]} - ${state.score[1]} ${CLUBS[1].name}`,
    VIEW.W / 2,
    452,
  );
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '13px sans-serif';
  ctx.fillText('Press R to play again', VIEW.W / 2, 486);
}

export function drawHud(ctx, state) {
  drawScoreboard(ctx, state);
  drawStamina(ctx, state);
  drawControlsHint(ctx);
  drawStats(ctx, state);
  if (state.phase === 'penalties') drawPenaltyTally(ctx, state);
  drawMessage(ctx, state);
  drawEndPanel(ctx, state);
}
