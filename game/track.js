// track.js — the circuit: a Catmull-Rom spline through control points, plus all track drawing.
// The same spline drives AI racing lines, lap counting and off-track slowdown, so what you
// see is exactly what the physics uses.

export const TRACK_W = 960;
export const TRACK_H = 600;
export const ROAD_HALF = 52;

// Control points give a fast top straight, a tight right hairpin, an S-bend along the
// bottom and a sweeping left climb back to the start/finish straight.
const POINTS = [
  [480, 86], [712, 86], [846, 158], [822, 292], [872, 408], [736, 516],
  [500, 500], [300, 528], [118, 452], [150, 318], [92, 188], [248, 86],
];

export function trackPoint(t) {
  const n = POINTS.length;
  const u = (((t % 1) + 1) % 1) * n;
  const i = Math.floor(u);
  const f = u - i;
  const p0 = POINTS[(i - 1 + n) % n];
  const p1 = POINTS[i];
  const p2 = POINTS[(i + 1) % n];
  const p3 = POINTS[(i + 2) % n];
  const curve = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f +
      (-a + 3 * b - 3 * c + d) * f * f * f);
  return [curve(p0[0], p1[0], p2[0], p3[0]), curve(p0[1], p1[1], p2[1], p3[1])];
}

export const SAMPLES = 840;
export const ROAD = [];
for (let i = 0; i < SAMPLES; i++) ROAD.push(trackPoint(i / SAMPLES));

// The muddy shortcut: a dirt chord across the infield. It is shorter but draggy, so it
// only pays off with a boost — a comeback route for a kart that is behind.
export const SHORTCUT = { x1: 238, y1: 452, x2: 700, y2: 168, half: 30 };

export function distToSegment(x, y, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  let t = ((x - s.x1) * dx + (y - s.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(x - (s.x1 + t * dx), y - (s.y1 + t * dy));
}

export function nearestOnTrack(x, y) {
  let best = Infinity;
  let bi = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const dx = x - ROAD[i][0];
    const dy = y - ROAD[i][1];
    const d = dx * dx + dy * dy;
    if (d < best) { best = d; bi = i; }
  }
  return { i: bi, t: bi / SAMPLES, dist: Math.sqrt(best) };
}

// Surface under a kart: 'road' is grippy, 'mud' drags, 'grass' nearly stops you.
export function surfaceAt(x, y) {
  const near = nearestOnTrack(x, y);
  if (near.dist <= ROAD_HALF) return { kind: 'road', near };
  if (distToSegment(x, y, SHORTCUT) <= SHORTCUT.half) return { kind: 'mud', near };
  return { kind: 'grass', near };
}

function roadPath(ctx) {
  ctx.beginPath();
  ROAD.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function drawTree(ctx, x, y, s) {
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(x - 4 * s, y, 8 * s, 18 * s);
  ctx.fillStyle = '#2f8f4e';
  ctx.beginPath(); ctx.arc(x, y - 8 * s, 24 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#3cab63';
  ctx.beginPath(); ctx.arc(x - 9 * s, y - 17 * s, 15 * s, 0, 7); ctx.fill();
  ctx.fillStyle = '#57c47e';
  ctx.beginPath(); ctx.arc(x + 8 * s, y - 14 * s, 11 * s, 0, 7); ctx.fill();
}

function drawGrandstand(ctx) {
  // A little grandstand and flags above the start straight, for a race-day feel.
  ctx.fillStyle = '#31457c';
  ctx.fillRect(596, 4, 196, 24);
  const crowd = ['#ffd23f', '#ff6b81', '#7bed9f', '#70a1ff', '#ffa502', '#eccc68'];
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < 23; i++) {
      ctx.fillStyle = crowd[(i + r * 3) % crowd.length];
      ctx.beginPath();
      ctx.arc(608 + i * 8, 12 + r * 9, 3.1, 0, 7);
      ctx.fill();
    }
  }
  for (const fx of [576, 812]) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(fx, 4); ctx.lineTo(fx, 40); ctx.stroke();
    ctx.fillStyle = fx < 480 ? '#ff4757' : '#2ed573';
    ctx.beginPath();
    ctx.moveTo(fx, 4); ctx.lineTo(fx + 26, 11); ctx.lineTo(fx, 19);
    ctx.closePath(); ctx.fill();
  }
}

export function drawTrack(ctx) {
  ctx.fillStyle = '#79c25f';
  ctx.fillRect(0, 0, TRACK_W, TRACK_H);
  ctx.fillStyle = '#ffffff10';
  for (let x = 0; x < TRACK_W; x += 76) ctx.fillRect(x, 0, 38, TRACK_H);
  // Flower speckles and a pond in the infield.
  const flowers = ['#fff', '#ffd6e8', '#fff3a3'];
  for (let i = 0; i < 90; i++) {
    const x = (i * 137) % TRACK_W;
    const y = (i * 89) % TRACK_H;
    if (nearestOnTrack(x, y).dist < ROAD_HALF + 14) continue;
    ctx.fillStyle = flowers[i % flowers.length];
    ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#5db9e8';
  ctx.beginPath(); ctx.ellipse(452, 398, 74, 34, -0.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#9fdcff';
  ctx.beginPath(); ctx.ellipse(430, 388, 42, 16, -0.25, 0, 7); ctx.fill();

  // Muddy shortcut under the road edges, with tyre ruts.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#a9743f';
  ctx.lineWidth = SHORTCUT.half * 2;
  ctx.beginPath(); ctx.moveTo(SHORTCUT.x1, SHORTCUT.y1); ctx.lineTo(SHORTCUT.x2, SHORTCUT.y2); ctx.stroke();
  ctx.strokeStyle = '#8a5a2e';
  ctx.lineWidth = 7;
  for (const off of [-13, 13]) {
    ctx.beginPath();
    ctx.moveTo(SHORTCUT.x1 + off, SHORTCUT.y1 + off * 0.4);
    ctx.lineTo(SHORTCUT.x2 + off, SHORTCUT.y2 + off * 0.4);
    ctx.stroke();
  }
  ctx.font = 'bold 15px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5d3d1a';
  ctx.save();
  ctx.translate(318, 382);
  ctx.rotate(Math.atan2(SHORTCUT.y2 - SHORTCUT.y1, SHORTCUT.x2 - SHORTCUT.x1));
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#5d3d1a';
  ctx.lineWidth = 4;
  ctx.strokeText('MUD SHORTCUT →', 0, 52);
  ctx.fillText('MUD SHORTCUT →', 0, 52);
  ctx.restore();

  // Road: red/white kerbs, asphalt, dashed centre line.
  ctx.lineJoin = 'round';
  roadPath(ctx); ctx.strokeStyle = '#f4f4f4'; ctx.lineWidth = ROAD_HALF * 2 + 15; ctx.stroke();
  roadPath(ctx); ctx.strokeStyle = '#d33f49'; ctx.lineWidth = ROAD_HALF * 2 + 15;
  ctx.setLineDash([34, 34]); ctx.stroke(); ctx.setLineDash([]);
  roadPath(ctx); ctx.strokeStyle = '#3d4356'; ctx.lineWidth = ROAD_HALF * 2; ctx.stroke();
  roadPath(ctx); ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = 3;
  ctx.setLineDash([22, 26]); ctx.stroke(); ctx.setLineDash([]);

  // Chequered start/finish line at t = 0, across the top straight.
  const [sx, sy] = trackPoint(0);
  const [ax, ay] = trackPoint(0.004);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(Math.atan2(ay - sy, ax - sx));
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.fillRect(-7 + c * 7, -ROAD_HALF + r * (ROAD_HALF * 2 / 8), 7, ROAD_HALF * 2 / 8);
    }
  }
  ctx.restore();
  ctx.font = 'bold 15px system-ui';
  ctx.fillStyle = '#1d5c2e';
  ctx.fillText('🏁 START / FINISH', sx, sy + ROAD_HALF + 24);

  drawGrandstand(ctx);
  const trees = [[330, 238, 1], [612, 392, 1.1], [392, 300, 0.8], [560, 238, 0.85],
    [300, 392, 0.9], [668, 300, 0.75], [480, 300, 0.65]];
  for (const [x, y, s] of trees) drawTree(ctx, x, y, s);

  // Cones marking the hairpin apex.
  for (const t of [0.205, 0.225, 0.245]) {
    const [x, y] = trackPoint(t);
    ctx.fillStyle = '#ff7f27';
    ctx.beginPath();
    ctx.moveTo(x, y - 40); ctx.lineTo(x - 8, y - 24); ctx.lineTo(x + 8, y - 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 5, y - 31, 10, 4);
  }
}
