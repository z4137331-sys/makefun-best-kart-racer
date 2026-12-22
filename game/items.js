// items.js — boost pads, floating item crates (turbo / banana), dropped peels.
"use strict";

const Items = (() => {
  const pads = [];    // {x,y,angle} chevron strips that grant a short boost
  const crates = [];  // {x,y,active,timer} item boxes
  const peels = [];   // {x,y,owner,age} banana hazards

  function reset() {
    pads.length = 0; crates.length = 0; peels.length = 0;
    const L = Track.totalLen;
    // Boost pads on the exits of the big corners.
    for (const frac of [0.16, 0.38, 0.57, 0.79]) {
      const p = Track.atLength(L * frac, 0);
      pads.push({ x: p.x, y: p.y, angle: p.angle });
    }
    // Two rows of three crates across the road.
    for (const frac of [0.27, 0.68]) {
      for (const side of [-34, 0, 34]) {
        const p = Track.atLength(L * frac, side);
        crates.push({ x: p.x, y: p.y, active: true, timer: 0 });
      }
    }
  }

  function rollItem(kart, race) {
    // Trailing racers get turbos more often; leaders mostly get bananas to defend.
    const sorted = [...race.karts].sort((a, b) => b.progress - a.progress);
    const place = sorted.indexOf(kart);          // 0 = leading
    const turboChance = 0.3 + place * 0.11;
    return Math.random() < turboChance ? "turbo" : "banana";
  }

  function useItem(kart) {
    if (!kart.item || kart.spin > 0) return;
    if (kart.item === "turbo") {
      kart.boost = Math.max(kart.boost, 1.5);
    } else if (kart.item === "banana") {
      peels.push({
        x: kart.x - Math.cos(kart.angle) * 30,
        y: kart.y - Math.sin(kart.angle) * 30,
        owner: kart, age: 0,
      });
    }
    kart.item = null;
    kart.itemCooldown = 0.6;
  }

  function update(dt, race) {
    for (const crate of crates) {
      if (!crate.active) {
        crate.timer -= dt;
        if (crate.timer <= 0) crate.active = true;
      }
    }
    for (const peel of peels) peel.age += dt;

    for (const kart of race.karts) {
      if (kart.finished) continue;
      // Boost pads.
      for (const pad of pads) {
        if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 34 && kart.spin <= 0) {
          kart.boost = Math.max(kart.boost, 0.85);
        }
      }
      // Crates.
      if (!kart.item && kart.itemCooldown <= 0) {
        for (const crate of crates) {
          if (crate.active && Math.hypot(kart.x - crate.x, kart.y - crate.y) < 30) {
            crate.active = false;
            crate.timer = 6;
            kart.item = rollItem(kart, race);
            if (!kart.isPlayer) kart.aiUseAt = race.time + 0.8 + Math.random() * 2.2;
            break;
          }
        }
      }
      // AI spends its item after a short, human-ish delay.
      if (!kart.isPlayer && kart.item && race.time >= (kart.aiUseAt || 0)) useItem(kart);
      // Peels: spin anyone who runs over one (owner is safe for the first second).
      for (let i = peels.length - 1; i >= 0; i--) {
        const peel = peels[i];
        if (peel.owner === kart && peel.age < 1) continue;
        if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 24 && kart.spin <= 0) {
          kart.spin = 1.15;
          kart.boost = 0;
          peels.splice(i, 1);
        }
      }
    }
  }

  function draw(ctx, time) {
    // Boost pads: glowing chevrons.
    for (const pad of pads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      const pulse = 0.65 + Math.sin(time * 6) * 0.25;
      ctx.fillStyle = `rgba(255,150,40,${pulse})`;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 18 - 6, -26); ctx.lineTo(i * 18 + 10, 0); ctx.lineTo(i * 18 - 6, 26);
        ctx.lineTo(i * 18 - 14, 26); ctx.lineTo(i * 18 + 2, 0); ctx.lineTo(i * 18 - 14, -26);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // Crates: bobbing rainbow boxes with a question mark.
    for (const crate of crates) {
      if (!crate.active) continue;
      const bob = Math.sin(time * 3.4 + crate.x * 0.05) * 4;
      ctx.save();
      ctx.translate(crate.x, crate.y + bob);
      ctx.rotate(Math.sin(time * 2 + crate.y) * 0.18);
      const hue = (time * 90 + crate.x) % 360;
      ctx.fillStyle = `hsl(${hue},85%,62%)`;
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(-15, -15, 30, 30, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.font = "900 22px system-ui, sans-serif";
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText("?", 0, 1);
      ctx.restore();
    }
    // Banana peels.
    for (const peel of peels) {
      ctx.save();
      ctx.translate(peel.x, peel.y);
      ctx.fillStyle = "#ffe14d";
      for (const rot of [-0.7, 0, 0.7]) {
        ctx.save(); ctx.rotate(rot);
        ctx.beginPath(); ctx.ellipse(0, -8, 4.5, 10, 0, 0, 7); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#8a6d1f";
      ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, 7); ctx.fill();
      ctx.restore();
    }
  }

  return { reset, update, draw, useItem };
})();
