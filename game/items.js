// items.js — pickup crates, banana peels and item effects.
// Crates sit on racing lines and off them: the fast line is contested, the safe line is slow.

import { trackPoint } from './track.js';

export const ITEM_LABEL = {
  boost: '⭐ Boost',
  peel: '🍌 Banana peel',
  shield: '🛡️ Shield',
};

// Where crates respawn, as spline positions with a sideways offset from the centre line.
const CRATE_SPOTS = [
  [0.06, -24], [0.06, 24], [0.17, 0], [0.30, -26], [0.30, 26],
  [0.44, 0], [0.56, -24], [0.56, 24], [0.70, 0], [0.83, -26], [0.83, 26], [0.94, 0],
];

export function makeCrates() {
  return CRATE_SPOTS.map(([t, off]) => {
    const [x, y] = trackPoint(t);
    const [nx, ny] = trackPoint(t + 0.004);
    const ang = Math.atan2(ny - y, nx - x) + Math.PI / 2;
    return { x: x + Math.cos(ang) * off, y: y + Math.sin(ang) * off, taken: false, respawn: 0 };
  });
}

export function rollItem(kart, standings) {
  // Comeback weighting: karts further back roll boosts more often, the leader gets defence.
  const rank = standings.findIndex((k) => k.idx === kart.idx);
  const r = Math.random();
  if (rank >= 3) return r < 0.62 ? 'boost' : r < 0.85 ? 'shield' : 'peel';
  if (rank === 0) return r < 0.45 ? 'peel' : r < 0.8 ? 'shield' : 'boost';
  return r < 0.42 ? 'boost' : r < 0.72 ? 'peel' : 'shield';
}

export function useItem(state, kart, announce) {
  if (!kart.item || kart.finishTime !== null) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'boost') {
    kart.boost = Math.max(kart.boost, 1.25);
    if (!kart.ai) announce('⭐ Boost! Hold on tight!');
  } else if (item === 'shield') {
    kart.shield = true;
    if (!kart.ai) announce('🛡️ Shield up — one hit blocked.');
  } else if (item === 'peel') {
    state.peels.push({
      x: kart.x - Math.cos(kart.angle) * 36,
      y: kart.y - Math.sin(kart.angle) * 36,
      owner: kart.idx,
      age: 0,
      dead: false,
    });
    if (!kart.ai) announce('🍌 Peel dropped behind you!');
  }
  state.sfx(item);
}

// Crates and peels, checked every frame for every kart. Returns nothing; mutates state.
export function updateItems(state, dt, standings, announce) {
  for (const crate of state.crates) {
    if (crate.taken) {
      crate.respawn -= dt;
      if (crate.respawn <= 0) crate.taken = false;
    }
  }
  for (const kart of state.karts) {
    if (kart.finishTime !== null) continue;
    for (const crate of state.crates) {
      if (!crate.taken && !kart.item && Math.hypot(kart.x - crate.x, kart.y - crate.y) < 30) {
        crate.taken = true;
        crate.respawn = 7;
        kart.item = rollItem(kart, standings);
        state.sfx('pickup');
        if (!kart.ai) announce('🎁 Got ' + ITEM_LABEL[kart.item] + ' — press Space!');
      }
    }
    for (const peel of state.peels) {
      if (peel.dead || peel.owner === kart.idx || peel.age < 0.5) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 25 && kart.spin <= 0) {
        peel.dead = true;
        if (kart.shield) {
          kart.shield = false;
          state.sfx('shield');
          if (!kart.ai) announce('🛡️ Shield blocked the banana peel!');
        } else {
          kart.spin = 0.95; // exactly one full spin, then control returns
          state.sfx('spin');
          if (!kart.ai) announce('🍌 Whoa — banana peel! You spun out!');
          else if (kart.idx !== 0) announce('🍌 ' + kart.name + ' hit a banana peel!');
        }
      }
    }
  }
  for (const peel of state.peels) peel.age += dt;
  state.peels = state.peels.filter((p) => !p.dead && p.age < 30);
}

export function drawItems(ctx, state, now) {
  for (const crate of state.crates) {
    if (crate.taken) continue;
    const bob = Math.sin(now / 280 + crate.x) * 3;
    ctx.save();
    ctx.translate(crate.x, crate.y + bob);
    ctx.fillStyle = '#00000033';
    ctx.beginPath(); ctx.ellipse(0, 16 - bob, 17, 6, 0, 0, 7); ctx.fill();
    const grad = ctx.createLinearGradient(-16, -16, 16, 16);
    grad.addColorStop(0, '#ffe259');
    grad.addColorStop(1, '#ff7518');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-16, -16, 32, 32, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a2d00';
    ctx.font = '900 22px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
  ctx.textBaseline = 'alphabetic';
  for (const peel of state.peels) {
    ctx.font = '23px serif';
    ctx.textAlign = 'center';
    ctx.fillText('🍌', peel.x, peel.y + 8);
  }
}
