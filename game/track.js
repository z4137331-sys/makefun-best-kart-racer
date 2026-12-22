// track.js — Sunset Circuit: a closed Catmull-Rom loop, geometry queries and scenery.
// World units are pixels on a 1600x1000 field; the camera in main.js follows the player.
"use strict";

const Track = (() => {
  const ROAD_HALF = 62;          // half the asphalt width
  const SAMPLES_PER_SEG = 40;    // spline resolution between control points

  // Control points of the circuit, clockwise from the start straight.
  const CONTROL = [
    [300, 780], [620, 820], [980, 800], [1260, 700],
    [1330, 500], [1180, 360], [900, 400], [760, 260],
    [520, 180], [300, 240], [210, 420], [330, 580],
  ];

  function catmull(p0, p1, p2, p3, t) {
    const t2 = t * t, t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    ];
  }

  // Dense centerline samples with tangent + cumulative length.
  const pts = [];
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let s = 0; s < SAMPLES_PER_SEG; s++) {
      const [x, y] = catmull(p0, p1, p2, p3, s / SAMPLES_PER_SEG);
      pts.push({ x, y, angle: 0, len: 0 });
    }
  }
  let totalLen = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.len = totalLen;
    totalLen += Math.hypot(b.x - a.x, b.y - a.y);
  }

  // Decorative trees scattered off-road, fixed seed so the scene is stable.
  const trees = [];
  let seed = 1234567;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  while (trees.length < 90) {
    const x = 40 + rand() * 1520, y = 40 + rand() * 920;
    if (nearest(x, y).dist > ROAD_HALF + 34) trees.push({ x, y, r: 12 + rand() * 14 });
  }

  // Closest centerline sample to (x,y). hint narrows the search window for speed.
  function nearest(x, y, hint) {
    let best = 0, bestD = Infinity;
    const n = pts.length;
    const from = hint == null ? 0 : hint - 60;
    const to = hint == null ? n : hint + 60;
    for (let k = from; k < to; k++) {
      const i = ((k % n) + n) % n;
      const dx = pts[i].x - x, dy = pts[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { index: best, dist: Math.sqrt(bestD), point: pts[best] };
  }

  // Point at arc-length s (wraps), shifted sideways by `side` pixels.
  function atLength(s, side = 0) {
    const wrapped = ((s % totalLen) + totalLen) % totalLen;
    let lo = 0, hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (pts[mid].len <= wrapped) lo = mid; else hi = mid - 1;
    }
    const p = pts[lo];
    const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
    return { x: p.x + nx * side, y: p.y + ny * side, angle: p.angle, index: lo };
  }

  function strokePath(ctx, width, style, dash) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.setLineDash(dash || []);
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function draw(ctx, cam) {
    // Grass with mowing stripes.
    ctx.fillStyle = "#2e7d46";
    ctx.fillRect(cam.x - 20, cam.y - 20, cam.w + 40, cam.h + 40);
    ctx.fillStyle = "rgba(255,255,255,0.045)";
    for (let x = Math.floor(cam.x / 120) * 120; x < cam.x + cam.w; x += 240) {
      ctx.fillRect(x, cam.y - 20, 120, cam.h + 40);
    }
    // Kerbs (red/white dashes), asphalt, centre dashes.
    strokePath(ctx, ROAD_HALF * 2 + 16, "#e8e3d8");
    strokePath(ctx, ROAD_HALF * 2 + 16, "#c93b3b", [46, 46]);
    strokePath(ctx, ROAD_HALF * 2, "#4a4a55");
    strokePath(ctx, 4, "rgba(255,240,200,0.75)", [34, 30]);

    // Start/finish checker band across the road at s = 0.
    const start = atLength(0);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(start.angle);
    const cell = 13;
    for (let row = 0; row < 2; row++) {
      for (let col = -4; col < 4; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? "#111" : "#fff";
        ctx.fillRect(row * cell - cell, col * cell, cell, cell);
      }
    }
    ctx.restore();

    // Trees: trunk + layered canopy with a warm sunset rim.
    for (const t of trees) {
      if (t.x < cam.x - 60 || t.x > cam.x + cam.w + 60 ||
          t.y < cam.y - 60 || t.y > cam.y + cam.h + 60) continue;
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.beginPath(); ctx.ellipse(t.x + 5, t.y + 7, t.r, t.r * 0.55, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#1d5c33";
      ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, 7); ctx.fill();
      ctx.fillStyle = "#2f8f4e";
      ctx.beginPath(); ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.3, t.r * 0.62, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,170,90,0.5)";
      ctx.beginPath(); ctx.arc(t.x - t.r * 0.45, t.y - t.r * 0.45, t.r * 0.3, 0, 7); ctx.fill();
    }
  }

  return { ROAD_HALF, pts, totalLen, nearest, atLength, draw };
})();
