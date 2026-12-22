// karts.js — the six racers: arcade physics, AI drivers, drift boost, lap tracking.
"use strict";

const Karts = (() => {
  const RACERS = [
    { name: "You",   color: "#ffd166", trim: "#b3541e", skill: 1.00, player: true },
    { name: "Mango", color: "#ef476f", trim: "#8c1d40", skill: 0.985 },
    { name: "Pico",  color: "#06d6a0", trim: "#046c52", skill: 0.965 },
    { name: "Vela",  color: "#4cc9f0", trim: "#1d5f7a", skill: 0.95 },
    { name: "Bram",  color: "#b388ff", trim: "#5e35b1", skill: 0.935 },
    { name: "Nox",   color: "#f4f1de", trim: "#6b705c", skill: 0.92 },
  ];

  const MAX_SPEED = 262;       // px/s on asphalt
  const OFFROAD_MAX = 118;     // px/s on grass
  const ACCEL = 215;
  const BRAKE = 420;
  const TURN = 2.6;            // rad/s at full lock

  function makeKart(def, slot) {
    // Grid: two columns behind the start line, player starts last for a comeback race.
    const row = Math.floor(slot / 2), col = slot % 2;
    const spot = Track.atLength(-46 - row * 52, col === 0 ? -28 : 28);
    return {
      def, name: def.name, isPlayer: !!def.player,
      x: spot.x, y: spot.y, angle: spot.angle,
      vx: 0, vy: 0, speed: 0,
      progress: -46 - row * 52,   // unwrapped arc-length along the circuit
      lastIndex: spot.index,
      lap: 1, finished: false, finishTime: 0,
      boost: 0, spin: 0, driftCharge: 0, drifting: false,
      item: null, itemCooldown: 0,
      aiOffset: (slot - 2.5) * 13,
      aiWobble: Math.random() * Math.PI * 2,
    };
  }

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  // input: {throttle:-1..1, steer:-1..1, drift:bool}
  function drive(kart, input, dt, race) {
    if (kart.spin > 0) {
      kart.spin -= dt;
      kart.angle += dt * 11;
      kart.speed *= Math.max(0, 1 - dt * 3.2);
    } else {
      const near = Track.nearest(kart.x, kart.y, kart.lastIndex);
      const offroad = near.dist > Track.ROAD_HALF - 6;
      let top = offroad ? OFFROAD_MAX : MAX_SPEED;
      if (kart.boost > 0) { kart.boost -= dt; top += 190; }

      if (input.throttle > 0) kart.speed += ACCEL * input.throttle * dt;
      else if (input.throttle < 0) kart.speed += (kart.speed > 8 ? -BRAKE : -ACCEL * 0.55) * dt;
      else kart.speed -= kart.speed * 0.55 * dt;                    // rolling drag
      kart.speed -= kart.speed * Math.abs(kart.speed) / 26000 * dt; // aero drag
      kart.speed = Math.max(-110, Math.min(top + (kart.boost > 0 ? 60 : 0), kart.speed));
      if (offroad && kart.speed > OFFROAD_MAX) kart.speed = Math.max(OFFROAD_MAX, kart.speed - 300 * dt);

      // Steering bites harder at speed; drifting trades grip for a chargeable boost.
      const grip = Math.min(1, Math.abs(kart.speed) / 130);
      kart.drifting = input.drift && Math.abs(input.steer) > 0.1 && kart.speed > 170;
      const turnRate = TURN * (kart.drifting ? 1.45 : 1) * grip * Math.sign(kart.speed || 1);
      kart.angle += input.steer * turnRate * dt;
      if (kart.drifting) kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
      else if (kart.driftCharge > 0) {
        if (kart.driftCharge > 0.45) kart.boost = Math.max(kart.boost, 0.55 + kart.driftCharge * 0.5);
        kart.driftCharge = 0;
      }
    }

    kart.vx = Math.cos(kart.angle) * kart.speed;
    kart.vy = Math.sin(kart.angle) * kart.speed;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.x = Math.max(24, Math.min(1576, kart.x));
    kart.y = Math.max(24, Math.min(976, kart.y));

    // Unwrapped progress: arc-length delta between nearest samples, wrap-aware.
    const near = Track.nearest(kart.x, kart.y, kart.lastIndex);
    let delta = near.point.len - Track.pts[kart.lastIndex].len;
    if (delta > Track.totalLen / 2) delta -= Track.totalLen;
    if (delta < -Track.totalLen / 2) delta += Track.totalLen;
    kart.lastIndex = near.index;
    kart.progress += delta;
    kart.lap = Math.max(1, Math.min(race.laps, Math.floor(kart.progress / Track.totalLen) + 1));
    if (!kart.finished && kart.progress >= race.laps * Track.totalLen) {
      kart.finished = true;
      kart.finishTime = race.time;
    }
    if (kart.itemCooldown > 0) kart.itemCooldown -= dt;
  }

  // AI: chase a point ahead on the racing line, ease off for sharp bends,
  // gentle rubber-banding keeps the pack honest but beatable.
  function aiInput(kart, dt, race, playerProgress) {
    const lookAhead = 90 + Math.abs(kart.speed) * 0.55;
    kart.aiWobble += dt * 0.7;
    const lane = kart.aiOffset + Math.sin(kart.aiWobble) * 16;
    const target = Track.atLength(kart.progress + lookAhead, lane);
    const want = Math.atan2(target.y - kart.y, target.x - kart.x);
    const diff = angleDiff(want, kart.angle);
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    const ahead = Track.atLength(kart.progress + lookAhead * 1.7, lane);
    const bend = Math.abs(angleDiff(ahead.angle, target.angle));
    let throttle = bend > 0.85 ? 0.25 : bend > 0.5 ? 0.62 : 1;
    throttle *= kart.def.skill;

    const gap = playerProgress - kart.progress;
    if (gap > 700) throttle *= 1.07;        // catch-up
    else if (gap < -700) throttle *= 0.94;  // ease off when far ahead
    if (kart.finished) throttle = 0.35;
    return { throttle, steer, drift: bend > 0.6 && kart.speed > 185 };
  }

  function drawKart(ctx, kart, time) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    // Soft shadow.
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath(); ctx.ellipse(3, 6, 20, 11, kart.angle, 0, 7); ctx.fill();
    ctx.rotate(kart.angle);

    if (kart.boost > 0) {  // exhaust flame
      const flick = 16 + Math.sin(time * 40 + kart.x) * 6;
      const grad = ctx.createLinearGradient(-16, 0, -16 - flick - 16, 0);
      grad.addColorStop(0, "rgba(255,220,120,0.95)");
      grad.addColorStop(0.5, "rgba(255,120,40,0.8)");
      grad.addColorStop(1, "rgba(255,60,20,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-15, -6); ctx.lineTo(-16 - flick - 16, 0); ctx.lineTo(-15, 6);
      ctx.closePath(); ctx.fill();
    }
    if (kart.drifting) {   // tyre smoke
      ctx.fillStyle = "rgba(240,240,240,0.35)";
      ctx.beginPath(); ctx.arc(-14, -10, 7, 0, 7); ctx.arc(-14, 10, 7, 0, 7); ctx.fill();
    }

    // Wheels.
    ctx.fillStyle = "#191919";
    for (const [wx, wy] of [[11, -13], [11, 9], [-13, -13], [-13, 9]]) {
      ctx.fillRect(wx, wy, 10, 6);
    }
    // Body: rounded nose, side pods, seat and driver helmet.
    ctx.fillStyle = kart.def.color;
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.quadraticCurveTo(18, -11, 4, -11);
    ctx.lineTo(-15, -11); ctx.quadraticCurveTo(-19, 0, -15, 11);
    ctx.lineTo(4, 11); ctx.quadraticCurveTo(18, 11, 20, 0);
    ctx.fill();
    ctx.fillStyle = kart.def.trim;
    ctx.fillRect(-17, -13, 7, 26);                       // rear wing
    ctx.beginPath(); ctx.ellipse(-3, 0, 9, 7.5, 0, 0, 7); ctx.fill();  // seat
    ctx.fillStyle = "#fff7e8";
    ctx.beginPath(); ctx.arc(-2, 0, 6.4, 0, 7); ctx.fill();            // helmet
    ctx.fillStyle = kart.def.trim;
    ctx.beginPath(); ctx.arc(0.5, 0, 5.2, -0.9, 0.9); ctx.fill();      // visor
    ctx.restore();

    if (kart.isPlayer) {  // marker so you never lose yourself in the pack
      ctx.save();
      ctx.translate(kart.x, kart.y - 34 + Math.sin(time * 5) * 3);
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.moveTo(0, 9); ctx.lineTo(-8, -4); ctx.lineTo(8, -4);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  return { RACERS, makeKart, drive, aiInput, drawKart, angleDiff };
})();
