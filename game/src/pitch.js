// Pitch geometry and pitch painting. All coordinates are pitch coordinates:
// x runs 0..W down the length, y runs 0..H across the width. The canvas is
// larger than the pitch so stands and the scoreboard have somewhere to live.

export const PITCH = {
  W: 1050,
  H: 680,
  GOAL_HALF: 60,
  GOAL_DEPTH: 30,
  BOX_DEPTH: 140,
  BOX_HALF: 175,
  SIX_DEPTH: 55,
  SIX_HALF: 105,
  CENTER_R: 85,
  SPOT_DIST: 165,
};

export const VIEW = {
  W: 1280,
  H: 800,
  OX: 115,
  OY: 60,
};

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function arc(ctx, x, y, r, a0, a1) {
  ctx.beginPath();
  ctx.arc(x, y, r, a0, a1);
  ctx.stroke();
}

// Paint the grass, the marked areas and both goals. Called once per frame
// from drawGame, which has already translated into pitch coordinates.
export function drawPitch(ctx) {
  const { W, H } = PITCH;
  ctx.save();

  // Mow stripes down the length of the pitch.
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f46';
    ctx.fillRect((W / stripes) * i, 0, W / stripes + 1, H);
  }

  // Touchlines and halfway line.
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
  line(ctx, W / 2, 0, W / 2, H);

  // Centre circle and spot.
  arc(ctx, W / 2, H / 2, PITCH.CENTER_R, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 4, 0, Math.PI * 2);
  ctx.fill();

  // Penalty areas, six-yard boxes, penalty spots and arcs, both ends.
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : W;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      side === 0 ? 0 : W - PITCH.BOX_DEPTH,
      H / 2 - PITCH.BOX_HALF,
      PITCH.BOX_DEPTH,
      PITCH.BOX_HALF * 2,
    );
    ctx.strokeRect(
      side === 0 ? 0 : W - PITCH.SIX_DEPTH,
      H / 2 - PITCH.SIX_HALF,
      PITCH.SIX_DEPTH,
      PITCH.SIX_HALF * 2,
    );
    ctx.beginPath();
    ctx.arc(x0 + dir * PITCH.SPOT_DIST, H / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    const arcStart = side === 0 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2;
    const arcEnd = side === 0 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2;
    arc(ctx, x0 + dir * PITCH.SPOT_DIST, H / 2, 95, arcStart, arcEnd);
    // Corner arcs.
    for (const cy of [0, H]) {
      arc(ctx, x0, cy, 14, side === 0 ? (cy === 0 ? 0 : -Math.PI / 2) : (cy === 0 ? Math.PI / 2 : Math.PI), side === 0 ? (cy === 0 ? Math.PI / 2 : 0) : (cy === 0 ? Math.PI : Math.PI / 2));
    }
  }

  // Goals: a white frame and a net box behind each goal line.
  for (const side of [0, 1]) {
    const gx = side === 0 ? -PITCH.GOAL_DEPTH : W;
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(gx, H / 2 - PITCH.GOAL_HALF, PITCH.GOAL_DEPTH, PITCH.GOAL_HALF * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.strokeRect(gx, H / 2 - PITCH.GOAL_HALF, PITCH.GOAL_DEPTH, PITCH.GOAL_HALF * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      line(ctx, gx + (PITCH.GOAL_DEPTH / 5) * i, H / 2 - PITCH.GOAL_HALF, gx + (PITCH.GOAL_DEPTH / 5) * i, H / 2 + PITCH.GOAL_HALF);
    }
    for (let i = 1; i < 6; i++) {
      line(ctx, gx, H / 2 - PITCH.GOAL_HALF + (PITCH.GOAL_HALF * 2 / 6) * i, gx + PITCH.GOAL_DEPTH, H / 2 - PITCH.GOAL_HALF + (PITCH.GOAL_HALF * 2 / 6) * i);
    }
  }

  ctx.restore();
}

// Goal mouth centre for a team index: team 0 attacks the right goal.
export function goalCenter(team) {
  return team === 0
    ? { x: PITCH.W, y: PITCH.H / 2 }
    : { x: 0, y: PITCH.H / 2 };
}

// The goal a team defends.
export function ownGoalCenter(team) {
  return team === 0
    ? { x: 0, y: PITCH.H / 2 }
    : { x: PITCH.W, y: PITCH.H / 2 };
}
