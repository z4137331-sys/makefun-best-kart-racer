// main.js — Turbo Tumble Kart: race state, input (keyboard, mouse, touch), HUD and the loop.
// Track drawing lives in track.js, driving in karts.js, crates and peels in items.js.

import { TRACK_H, TRACK_W, drawTrack, trackPoint } from './track.js';
import { collideKarts, drawKart, makeKart, standings, updateKart } from './karts.js';
import { ITEM_LABEL, drawItems, makeCrates, updateItems, useItem } from './items.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const LAPS = 3;

// Tiny synth for pickups, boosts and the finish fanfare — no audio files to load.
let audio = null;
let soundOn = true;
function tone(freq, dur, type = 'sine', delay = 0, gain = 0.08) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(amp).connect(audio.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  } catch { /* sound is decoration; never break the race for it */ }
}
function sfx(kind) {
  if (kind === 'pickup') { tone(880, 0.12, 'triangle'); tone(1320, 0.16, 'triangle', 0.07); }
  else if (kind === 'boost') tone(320, 0.35, 'sawtooth', 0, 0.05);
  else if (kind === 'spin') tone(700, 0.4, 'square', 0, 0.04);
  else if (kind === 'shield') tone(520, 0.2, 'sine');
  else if (kind === 'lap') { tone(660, 0.14, 'triangle'); tone(990, 0.2, 'triangle', 0.1); }
  else if (kind === 'finish') [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', i * 0.13, 0.09));
  else if (kind === 'count') tone(440, 0.15, 'square', 0, 0.05);
  else if (kind === 'go') tone(880, 0.4, 'square', 0, 0.06);
}

const state = {
  laps: LAPS,
  karts: [],
  crates: [],
  peels: [],
  confetti: [],
  running: false,
  countdown: 0,
  elapsed: 0,
  playerFinished: false,
  sfx,
};
const keys = {};
let pointer = null; // {x, y} in canvas coordinates while the mouse/touch is held on the track
let last = 0;
let lastCountShown = 99;

function announce(text) { $('msg').textContent = text; }

function reset() {
  state.karts = [0, 1, 2, 3, 4, 5].map(makeKart);
  state.crates = makeCrates();
  state.peels = [];
  state.confetti = [];
  state.elapsed = 0;
  state.playerFinished = false;
  state.countdown = 0;
}

function startRace() {
  reset();
  state.running = true;
  state.countdown = 3.4;
  lastCountShown = 99;
  $('start').textContent = '↻ Restart race';
  announce('On your marks…');
}

// Place a kart at a spline position for the staged screenshot scenes (?shot=…),
// which are also handy as a demo of each race moment.
function place(kart, t, lane, progress, speed) {
  const [x, y] = trackPoint(t);
  const [nx, ny] = trackPoint(t + 0.004);
  const ang = Math.atan2(ny - y, nx - x);
  kart.x = x + Math.cos(ang + Math.PI / 2) * lane;
  kart.y = y + Math.sin(ang + Math.PI / 2) * lane;
  kart.angle = ang;
  kart.progress = progress;
  kart.lap = Math.min(LAPS, Math.floor(progress) + 1);
  kart.speed = speed;
}

function stageScene(name) {
  reset();
  state.running = false;
  if (name === 'race') {
    state.elapsed = 19.8;
    place(state.karts[0], 0.328, -16, 1.328, 238);
    place(state.karts[1], 0.296, 18, 1.296, 226);
    place(state.karts[2], 0.362, 20, 1.362, 231);
    place(state.karts[3], 0.262, -20, 1.262, 219);
    place(state.karts[4], 0.398, -6, 1.398, 242);
    place(state.karts[5], 0.228, 8, 1.228, 208);
    state.karts[0].item = 'boost';
    state.karts[0].shield = true;
    state.peels = [{ x: state.karts[2].x - 52, y: state.karts[2].y + 30, owner: 0, age: 2, dead: false }];
    announce('Lap 2 — Ivy leads, you hold a ⭐ Boost and a shield. Space to fire it!');
  } else if (name === 'boost') {
    state.elapsed = 31.4;
    place(state.karts[0], 0.585, -10, 2.585, 330);
    state.karts[0].boost = 1.1;
    state.karts[0].item = 'peel';
    place(state.karts[4], 0.605, 18, 2.605, 246);
    place(state.karts[2], 0.552, 22, 2.552, 238);
    place(state.karts[1], 0.525, -22, 2.525, 224);
    place(state.karts[3], 0.495, 10, 2.495, 215);
    place(state.karts[5], 0.462, -8, 2.462, 202);
    state.peels = [{ x: state.karts[0].x - 70, y: state.karts[0].y - 18, owner: 0, age: 2, dead: false }];
    announce('Final lap — ⭐ Boost burning, closing on Ivy for the lead!');
  } else if (name === 'finish') {
    state.elapsed = 47.6;
    place(state.karts[0], 0.012, -12, 3.012, 250);
    state.karts[0].finishTime = 47.6;
    state.karts[0].boost = 0.7;
    state.playerFinished = true;
    place(state.karts[4], 0.972, 18, 2.972, 244);
    place(state.karts[2], 0.945, -20, 2.945, 236);
    place(state.karts[1], 0.918, 14, 2.918, 228);
    place(state.karts[3], 0.888, -10, 2.888, 219);
    place(state.karts[5], 0.855, 20, 2.855, 207);
    spawnConfetti();
    announce('🏁 You crossed the finish first in 47.6s — champion!');
  } else {
    announce('Karts on the grid — six racers, 3 laps, crates on the racing line. Press Start!');
  }
}

function spawnConfetti() {
  const colors = ['#ffd23f', '#ff4757', '#2ed573', '#1e90ff', '#ffa502', '#a55eea'];
  for (let i = 0; i < 140; i++) {
    state.confetti.push({
      x: 60 + Math.random() * (TRACK_W - 120),
      y: Math.random() * TRACK_H,
      vx: -30 + Math.random() * 60,
      vy: 70 + Math.random() * 110,
      size: 5 + Math.random() * 7,
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI,
    });
  }
}

function playerInput() {
  let throttle = (keys.up ? 1 : 0) + (keys.down ? -0.55 : 0);
  let steer = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  if (pointer && state.running) {
    // Mouse driving: hold on the track and the kart steers toward the pointer, full throttle.
    const me = state.karts[0];
    const want = Math.atan2(pointer.y - me.y, pointer.x - me.x);
    let diff = want - me.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    steer = Math.max(-1, Math.min(1, diff * 2.2));
    throttle = Math.abs(diff) > 2.4 ? -0.4 : 1;
  }
  return { throttle, steer, drift: !!keys.drift };
}

function update(dt) {
  if (state.countdown > 0) {
    state.countdown -= dt;
    const shown = Math.ceil(state.countdown - 0.4);
    if (shown !== lastCountShown && shown >= 1) { lastCountShown = shown; sfx('count'); }
    if (state.countdown <= 0.4 && lastCountShown !== 0) {
      lastCountShown = 0;
      sfx('go');
      announce('GO! GO! GO!');
    }
  } else if (state.running && !state.playerFinished) {
    state.elapsed += dt;
  }
  const input = playerInput();
  for (const kart of state.karts) updateKart(state, kart, dt, input, announce);
  collideKarts(state);
  updateItems(state, dt, standings(state), announce);
  // Rivals use items on their own: boosts on straights, peels when someone is close behind.
  if (state.running && state.countdown <= 0) {
    for (const kart of state.karts) {
      if (!kart.ai || !kart.item) continue;
      const chaser = state.karts.some((o) => o !== kart &&
        Math.hypot(o.x - kart.x, o.y - kart.y) < 95 && o.progress < kart.progress);
      if ((kart.item === 'boost' && Math.random() < dt * 0.5) ||
          (kart.item === 'peel' && chaser && Math.random() < dt * 1.4) ||
          (kart.item === 'shield' && Math.random() < dt * 0.8)) {
        useItem(state, kart, announce);
      }
    }
  }
  if (state.playerFinished && state.confetti.length === 0) spawnConfetti();
  for (const c of state.confetti) {
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.rot += dt * 3;
    if (c.y > TRACK_H + 20) c.y = -20;
  }
}

function drawOverlay(now) {
  if (state.countdown > 0.4) {
    ctx.fillStyle = '#10131f88';
    ctx.fillRect(0, 0, TRACK_W, TRACK_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '900 34px system-ui';
    ctx.fillText('TURBO TUMBLE KART', TRACK_W / 2, TRACK_H / 2 - 86);
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 120px system-ui';
    ctx.fillText(String(Math.max(1, Math.ceil(state.countdown - 0.4))), TRACK_W / 2, TRACK_H / 2 + 44);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px system-ui';
    ctx.fillText('3 laps · 6 karts · crates, peels, shields and a muddy shortcut', TRACK_W / 2, TRACK_H / 2 + 92);
  } else if (state.countdown > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2ed573';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 8;
    ctx.font = '900 104px system-ui';
    ctx.strokeText('GO!', TRACK_W / 2, TRACK_H / 2 + 36);
    ctx.fillText('GO!', TRACK_W / 2, TRACK_H / 2 + 36);
  }
  for (const c of state.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
    ctx.restore();
  }
  if (state.playerFinished) {
    const order = standings(state);
    const rank = order.findIndex((k) => k.idx === 0) + 1;
    ctx.fillStyle = '#10131fd9';
    ctx.beginPath(); ctx.roundRect(TRACK_W / 2 - 235, 118, 470, 332, 22); ctx.fill();
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(TRACK_W / 2 - 235, 118, 470, 332, 22); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.font = '900 42px system-ui';
    ctx.fillText(rank === 1 ? '🏆 YOU WIN!' : '🏁 Finished #' + rank, TRACK_W / 2, 188);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px system-ui';
    ctx.fillText('Your time: ' + state.karts[0].finishTime.toFixed(1) + 's over ' + LAPS + ' laps', TRACK_W / 2, 222);
    ctx.font = 'bold 20px system-ui';
    order.forEach((kart, i) => {
      ctx.fillStyle = kart.color;
      ctx.beginPath(); ctx.roundRect(TRACK_W / 2 - 150, 244 + i * 29, 300, 24, 8); ctx.fill();
      ctx.fillStyle = '#10131f';
      ctx.fillText((i + 1) + '. ' + kart.name + (kart.finishTime !== null ? ' — ' + kart.finishTime.toFixed(1) + 's' : ' — Lap ' + Math.min(LAPS, kart.lap)), TRACK_W / 2, 262 + i * 29);
    });
    ctx.fillStyle = '#ffe98a';
    ctx.font = 'bold 17px system-ui';
    ctx.fillText('Press R or Start race to run it back', TRACK_W / 2, 428);
  }
  void now;
}

function hud() {
  const me = state.karts[0];
  const rank = standings(state).findIndex((k) => k.idx === 0) + 1;
  $('lap').textContent = '🏁 Lap ' + Math.min(LAPS, Math.max(1, me.lap)) + ' / ' + LAPS;
  $('pos').textContent = 'Position ' + rank + ' / 6';
  $('time').textContent = '⏱ ' + state.elapsed.toFixed(1) + 's';
  $('speed').textContent = Math.round(Math.abs(me.speed) * 0.36) + ' km/h' + (me.boost > 0 ? ' 🔥' : '');
  $('item').textContent = 'Item: ' + (me.item ? ITEM_LABEL[me.item] : me.shield ? '🛡️ Shield up' : '—');
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, last ? (ts - last) / 1000 : 0.016);
  last = ts;
  if (state.running) update(dt);
  else for (const c of state.confetti) { c.y += c.vy * dt; c.x += c.vx * dt; c.rot += dt * 3; if (c.y > TRACK_H + 20) c.y = -20; }
  drawTrack(ctx);
  drawItems(ctx, state, ts);
  [...state.karts].sort((a, b) => a.y - b.y).forEach((kart) => drawKart(ctx, kart));
  drawOverlay(ts);
  if (state.karts.length) hud();
}

// ---- input wiring -----------------------------------------------------------
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
};
addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; e.preventDefault(); }
  if (e.code === 'Space') { if (state.running) useItem(state, state.karts[0], announce); e.preventDefault(); }
  if (e.code === 'KeyR') startRace();
  if (e.code === 'Enter' && !state.running) startRace();
});
addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });

function canvasPoint(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) / rect.width * TRACK_W,
    y: (e.clientY - rect.top) / rect.height * TRACK_H,
  };
}
canvas.addEventListener('pointerdown', (e) => { pointer = canvasPoint(e); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => { if (pointer) pointer = canvasPoint(e); });
canvas.addEventListener('pointerup', () => { pointer = null; });
canvas.addEventListener('pointercancel', () => { pointer = null; });

$('start').addEventListener('click', startRace);
$('useItem').addEventListener('click', () => { if (state.running) useItem(state, state.karts[0], announce); });
$('sound').addEventListener('click', () => {
  soundOn = !soundOn;
  $('sound').textContent = soundOn ? '🔊 Sound on' : '🔇 Sound off';
});
document.querySelectorAll('#touch button').forEach((btn) => {
  const k = btn.dataset.k;
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); keys[k] = true; });
  btn.addEventListener('pointerup', () => { keys[k] = false; });
  btn.addEventListener('pointerleave', () => { keys[k] = false; });
});

// ?shot=grid|race|boost|finish stages a moment for screenshots; plain load is the grid.
const shot = new URLSearchParams(location.search).get('shot');
stageScene(shot || 'grid');
requestAnimationFrame(frame);
