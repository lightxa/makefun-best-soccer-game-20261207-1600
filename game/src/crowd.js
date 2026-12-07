// The crowd in the stands around the pitch. Hundreds of dots in the two
// clubs' colours and neutrals; when a goal goes in they jump, and the wave
// rolls around the ground while the excitement lasts.

import { PITCH, VIEW } from './pitch.js';
import { CLUBS } from './teams.js';
import { clamp, range } from './rng.js';

const DOT_COLORS = ['#0e7c7b', '#b3202c', '#f2f2f2', '#ffd23f', '#e8e8e8', '#3a6ea5', '#d97b29'];

export function createCrowd(rng) {
  const dots = [];
  const addRow = (x0, x1, y, count, jitter) => {
    for (let i = 0; i < count; i++) {
      const x = x0 + ((x1 - x0) * i) / count + range(rng, -jitter, jitter);
      dots.push({
        x,
        y: y + range(rng, -3, 3),
        color: CLUBS[0].crowd && rng() < 0.5
          ? (rng() < 0.5 ? CLUBS[0].crowd : CLUBS[1].crowd)
          : DOT_COLORS[Math.floor(rng() * DOT_COLORS.length)],
        phase: rng() * Math.PI * 2,
        speed: range(rng, 5, 9),
      });
    }
  };
  // Top and bottom stands, three rows each.
  for (let r = 0; r < 3; r++) {
    addRow(20, VIEW.W - 20, 14 + r * 14, 150, 4);
    addRow(20, VIEW.W - 20, VIEW.H - 14 - r * 14, 150, 4);
  }
  // Side stands, two columns each.
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 60; i++) {
      const y = 90 + (i / 60) * (VIEW.H - 180) + range(rng, -4, 4);
      dots.push({ x: 18 + r * 16, y, color: DOT_COLORS[Math.floor(rng() * DOT_COLORS.length)], phase: rng() * Math.PI * 2, speed: range(rng, 5, 9) });
      dots.push({ x: VIEW.W - 18 - r * 16, y, color: DOT_COLORS[Math.floor(rng() * DOT_COLORS.length)], phase: rng() * Math.PI * 2, speed: range(rng, 5, 9) });
    }
  }
  return { dots, excitement: 0, time: 0 };
}

export function crowdCheer(crowd) {
  crowd.excitement = 1;
}

export function updateCrowd(crowd, dt) {
  crowd.time += dt;
  crowd.excitement = clamp(crowd.excitement - dt * 0.12, 0.12, 1);
}

export function drawCrowd(ctx, crowd) {
  // Stand bases.
  ctx.fillStyle = '#1d2b3a';
  ctx.fillRect(0, 0, VIEW.W, VIEW.OY - 4);
  ctx.fillRect(0, VIEW.H - VIEW.OY + 4, VIEW.W, VIEW.OY - 4);
  ctx.fillRect(0, VIEW.OY - 4, VIEW.OX - 4, PITCH.H + 8);
  ctx.fillRect(VIEW.OX + PITCH.W + 4, VIEW.OY - 4, VIEW.OX - 4, PITCH.H + 8);
  // Hoardings with the ground's name.
  ctx.fillStyle = '#0e7c7b';
  ctx.fillRect(VIEW.OX, 0, PITCH.W, 8);
  ctx.fillRect(VIEW.OX, VIEW.H - 8, PITCH.W, 8);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const amp = 1 + crowd.excitement * 7;
  for (const d of crowd.dots) {
    const bounce = Math.abs(Math.sin(crowd.time * d.speed + d.phase)) * amp * crowd.excitement;
    ctx.fillStyle = d.color;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // A wave of raised arms sweeping the top stand when the crowd is up.
  if (crowd.excitement > 0.55) {
    const waveX = ((crowd.time * 260) % (VIEW.W + 240)) - 120;
    ctx.fillStyle = 'rgba(255,210,63,0.9)';
    for (let i = 0; i < 26; i++) {
      const x = waveX + i * 7;
      const y = 22 - Math.sin((i / 26) * Math.PI) * 12;
      ctx.fillRect(x, y, 3, 7);
    }
  }
}
