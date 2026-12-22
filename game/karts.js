// karts.js — the six racers: grid placement, player/AI driving, drift boosts, lap logic.
// A kart's race progress is its spline position plus whole laps, which is what standings,
// the lap counter and the finish all read — cutting the infield cannot fake a lap.

import { ROAD_HALF, TRACK_H, TRACK_W, nearestOnTrack, surfaceAt, trackPoint } from './track.js';

export const RACERS = [
  { name: 'You', color: '#ff4757', skill: 1 },
  { name: 'Pip', color: '#2ed573', skill: 0.94 },
  { name: 'Zoe', color: '#1e90ff', skill: 0.97 },
  { name: 'Max', color: '#ffa502', skill: 0.92 },
  { name: 'Ivy', color: '#eccc68', skill: 0.99 },
  { name: 'Leo', color: '#a55eea', skill: 0.9 },
];

export function makeKart(idx) {
  // Two-by-three starting grid just behind the start/finish line.
  const row = Math.floor(idx / 2);
  const col = idx % 2;
  const t = 0.966 - row * 0.021;
  const [x, y] = trackPoint(t);
  const [nx, ny] = trackPoint(t + 0.004);
  const ang = Math.atan2(ny - y, nx - x);
  const side = col === 0 ? -27 : 27;
  return {
    idx,
    name: RACERS[idx].name,
    color: RACERS[idx].color,
    skill: RACERS[idx].skill,
    ai: idx > 0,
    x: x + Math.cos(ang + Math.PI / 2) * side,
    y: y + Math.sin(ang + Math.PI / 2) * side,
    angle: ang,
    speed: 0,
    lap: 1,
    progress: t - 1, // negative until the line is crossed for lap 1
    boost: 0,
    spin: 0,
    shield: false,
    item: null,
    driftCharge: 0,
    lane: (idx - 2.5) * 11, // each rival prefers a slightly different racing line
    finishTime: null,
  };
}

function wrapDelta(a, b) {
  let d = a - b;
  while (d > 0.5) d -= 1;
  while (d < -0.5) d += 1;
  return d;
}

function aiControls(state, kart) {
  const near = nearestOnTrack(kart.x, kart.y);
  const aheadT = near.t + 0.02 + Math.abs(kart.speed) / 9000;
  const [cx, cy] = trackPoint(aheadT);
  const [nx, ny] = trackPoint(aheadT + 0.004);
  const sideAng = Math.atan2(ny - cy, nx - cx) + Math.PI / 2;
  // Aim at the racing line, but swerve around a peel that is right ahead.
  let tx = cx + Math.cos(sideAng) * kart.lane;
  let ty = cy + Math.sin(sideAng) * kart.lane;
  for (const peel of state.peels) {
    const d = Math.hypot(peel.x - kart.x, peel.y - kart.y);
    if (d < 78) {
      tx += (kart.x - peel.x) * 0.9;
      ty += (kart.y - peel.y) * 0.9;
    }
  }
  const want = Math.atan2(ty - kart.y, tx - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return {
    throttle: Math.abs(diff) > 1.2 ? 0.2 : 1,
    steer: Math.max(-1, Math.min(1, diff * 2.6)),
    drift: Math.abs(diff) > 0.55 && kart.speed > 170,
  };
}

export function updateKart(state, kart, dt, input, announce) {
  const surface = surfaceAt(kart.x, kart.y);
  let { throttle, steer, drift } = kart.ai ? aiControls(state, kart) : input;
  if (state.countdown > 0) throttle = 0;
  if (kart.finishTime !== null) { throttle = 0.35; steer = kart.ai ? steer : 0; }

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * (Math.PI * 2 / 0.95); // one exact spin over the stun
    kart.speed *= Math.pow(0.2, dt);
    throttle = 0;
  }
  if (kart.boost > 0) kart.boost -= dt;

  // Gentle rubber-banding keeps the pack together without deciding the race.
  const leader = Math.max(...state.karts.map((k) => k.progress));
  const catchUp = kart.ai ? Math.max(0, Math.min(0.09, (leader - kart.progress) * 0.35)) : 0;
  const surfaceTop = surface.kind === 'road' ? 258 : surface.kind === 'mud' ? 168 : 112;
  const top = surfaceTop * (kart.ai ? kart.skill + catchUp : 1) + (kart.boost > 0 ? 155 : 0);

  if (throttle > 0) kart.speed += (surface.kind === 'road' ? 215 : 130) * throttle * dt;
  else if (throttle < 0) kart.speed += 270 * throttle * dt;
  else kart.speed *= Math.pow(surface.kind === 'road' ? 0.45 : 0.1, dt);
  kart.speed = Math.max(-88, Math.min(top, kart.speed));

  if (Math.abs(kart.speed) > 4 && kart.spin <= 0) {
    const turn = (drift ? 3.5 : 2.4) * (0.55 + Math.min(1, Math.abs(kart.speed) / 195) * 0.65);
    kart.angle += steer * turn * dt * Math.sign(kart.speed) * (drift ? 1.22 : 1);
  }
  // Drift with intent: hold a slide, release into a boost.
  if (drift && steer !== 0 && Math.abs(kart.speed) > 125 && surface.kind === 'road') {
    kart.driftCharge += dt;
    if (kart.driftCharge > 0.8) {
      kart.boost = Math.max(kart.boost, 0.6);
      kart.driftCharge = 0;
      if (!kart.ai) announce('💨 Drift boost!');
      state.sfx('boost');
    }
  } else {
    kart.driftCharge = Math.max(0, kart.driftCharge - dt * 2);
  }

  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  kart.x = Math.max(22, Math.min(TRACK_W - 22, kart.x));
  kart.y = Math.max(22, Math.min(TRACK_H - 22, kart.y));

  // Progress from the spline; a jump larger than the shortcut can explain is ignored,
  // so teleporting across the infield never advances a lap.
  const tNow = surface.near.t;
  const delta = wrapDelta(tNow, ((kart.progress % 1) + 1) % 1);
  if (Math.abs(delta) < 0.16) kart.progress += delta;
  const lapNow = Math.floor(kart.progress) + 1;
  if (lapNow > kart.lap) {
    kart.lap = lapNow;
    if (kart.lap > state.laps && kart.finishTime === null) {
      kart.finishTime = state.elapsed;
      if (!kart.ai) state.playerFinished = true;
      announce('🏁 ' + kart.name + ' crossed the finish!');
      state.sfx('finish');
    } else if (!kart.ai && kart.lap <= state.laps) {
      announce(kart.lap === state.laps ? '🔔 Final lap — go, go, go!' : 'Lap ' + kart.lap + ' of ' + state.laps);
      state.sfx('lap');
    }
  }
}

export function collideKarts(state) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 35) {
        const push = (35 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const s = a.speed;
        a.speed = b.speed * 0.92;
        b.speed = s * 0.92;
      }
    }
  }
}

export function standings(state) {
  return [...state.karts].sort((a, b) => {
    if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
    if (a.finishTime !== null) return -1;
    if (b.finishTime !== null) return 1;
    return b.progress - a.progress;
  });
}

export function drawKart(ctx, kart) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Soft shadow first, so karts read against asphalt and grass alike.
  ctx.fillStyle = '#00000038';
  ctx.beginPath(); ctx.ellipse(3, 13, 24, 9, 0, 0, 7); ctx.fill();
  ctx.rotate(kart.angle);
  if (kart.boost > 0) {
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(-46 - Math.random() * 18, -9);
    ctx.lineTo(-46 - Math.random() * 18, 9);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff6d00';
    ctx.beginPath();
    ctx.moveTo(-22, 0); ctx.lineTo(-36 - Math.random() * 10, -5); ctx.lineTo(-36 - Math.random() * 10, 5);
    ctx.closePath(); ctx.fill();
  }
  if (kart.driftCharge > 0.25) {
    ctx.fillStyle = '#ffffffcc';
    for (const wy of [-15, 12]) {
      ctx.beginPath(); ctx.arc(-18, wy, 5 + Math.random() * 4, 0, 7); ctx.fill();
    }
  }
  ctx.fillStyle = '#151515';
  for (const [wx, wy] of [[13, -16], [13, 9], [-17, -16], [-17, 9]]) ctx.fillRect(wx, wy, 14, 7);
  ctx.fillStyle = kart.color;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(-22, -15, 46, 30, 10); ctx.fill(); ctx.stroke();
  // Nose stripe and seat make the driving direction obvious at a glance.
  ctx.fillStyle = '#ffffffdd';
  ctx.beginPath(); ctx.roundRect(9, -11, 13, 22, 5); ctx.fill();
  ctx.fillStyle = '#22252e';
  ctx.beginPath(); ctx.roundRect(-11, -10, 17, 20, 6); ctx.fill();
  ctx.fillStyle = kart.ai ? '#f1fa8c' : '#ffffff';
  ctx.beginPath(); ctx.arc(-2, 0, 8.5, 0, 7); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.fillRect(-10, -8.5, 16, 5);
  ctx.restore();

  if (kart.shield) {
    ctx.strokeStyle = '#6ee7ff';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 6]);
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 31, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.font = 'bold 12px system-ui';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#000000aa';
  ctx.fillText(kart.name, kart.x + 1, kart.y - 22);
  ctx.fillStyle = kart.ai ? '#fff' : '#ffd23f';
  ctx.fillText(kart.name, kart.x, kart.y - 23);
}

export { ROAD_HALF };
