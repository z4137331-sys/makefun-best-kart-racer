// main.js — Sunset Sprint Kart: race state machine, keyboard input, camera, HUD, loop.
"use strict";

(() => {
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const el = (id) => document.getElementById(id);
  const hud = {
    position: el("hud-position"), lap: el("hud-lap"), time: el("hud-time"),
    item: el("hud-item"), speed: el("hud-speed"),
    banner: el("banner"), standings: el("standings"),
  };

  const LAPS = 5;
  const keys = {};
  let race = null;

  function newRace() {
    // Player starts at the back of the grid; AI fills the slots ahead.
    const order = [...Karts.RACERS.slice(1), Karts.RACERS[0]];
    const karts = order.map((def, slot) => Karts.makeKart(def, slot));
    Items.reset();
    race = {
      karts,
      player: karts[karts.length - 1],
      laps: LAPS,
      time: 0,
      state: "countdown",       // countdown -> racing -> finished
      countdown: 3.6,
      paused: false,
      bannerUntil: 0,
    };
    hud.standings.hidden = true;
  }

  function standings() {
    return [...race.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  function playerInput() {
    const up = keys.ArrowUp || keys.KeyW;
    const down = keys.ArrowDown || keys.KeyS;
    const left = keys.ArrowLeft || keys.KeyA;
    const right = keys.ArrowRight || keys.KeyD;
    return {
      throttle: up ? 1 : down ? -1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      drift: !!(keys.ShiftLeft || keys.ShiftRight),
    };
  }

  function collideKarts() {
    // Gentle bumper-car separation so the pack feels physical, not ghostly.
    const ks = race.karts;
    for (let i = 0; i < ks.length; i++) {
      for (let j = i + 1; j < ks.length; j++) {
        const a = ks[i], b = ks[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 34) {
          const push = (34 - d) / 2, ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          const faster = Math.max(a.speed, b.speed);
          a.speed = a.speed * 0.82 + faster * 0.1;
          b.speed = b.speed * 0.82 + faster * 0.1;
        }
      }
    }
  }

  function update(dt) {
    if (race.paused) return;
    if (race.state === "countdown") {
      race.countdown -= dt;
      if (race.countdown <= 0) {
        race.state = "racing";
        race.bannerUntil = race.time + 0.9;
      }
      return;
    }
    race.time += dt;
    const prevLap = race.player.lap;
    const playerProgress = race.player.progress;
    for (const kart of race.karts) {
      const input = kart.isPlayer
        ? (race.player.finished ? Karts.aiInput(kart, dt, race, playerProgress) : playerInput())
        : Karts.aiInput(kart, dt, race, playerProgress);
      Karts.drive(kart, input, dt, race);
    }
    collideKarts();
    Items.update(dt, race);
    if (race.player.lap > prevLap && race.player.lap === LAPS) {
      race.bannerText = "Final Lap!";
      race.bannerUntil = race.time + 1.6;
    } else if (race.player.lap > prevLap) {
      race.bannerText = "Lap " + race.player.lap;
      race.bannerUntil = race.time + 1.2;
    }

    if (race.state === "racing" && race.player.finished) {
      race.state = "finished";
      showStandings();
    }
  }

  function fmtTime(t) {
    const m = Math.floor(t / 60), s = t - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, "0")}`;
  }
  const ordinal = (n) => ["1st", "2nd", "3rd", "4th", "5th", "6th"][n - 1] || n + "th";

  function showStandings() {
    const rows = standings().map((k, i) =>
      `<li class="${k.isPlayer ? "me" : ""}">${k.name}` +
      `${k.finished ? " — " + fmtTime(k.finishTime) : " — still racing"}</li>`).join("");
    const place = standings().indexOf(race.player) + 1;
    hud.standings.innerHTML =
      `<h2>${place === 1 ? "🏆 You win!" : "Finished " + ordinal(place)}</h2>` +
      `<ol>${rows}</ol><p>Press R to race again</p>`;
    hud.standings.hidden = false;
  }

  function drawMinimap(cam) {
    const w = 190, h = 120, x0 = canvas.width - w - 14, y0 = canvas.height - h - 14;
    const sx = w / 1600, sy = h / 1000;
    ctx.save();
    ctx.fillStyle = "rgba(14,9,28,0.66)";
    ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 10); ctx.fill();
    ctx.beginPath();
    Track.pts.forEach((p, i) => {
      const x = x0 + p.x * sx, y = y0 + p.y * sy;
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(255,240,210,0.75)"; ctx.stroke();
    for (const kart of race.karts) {
      ctx.fillStyle = kart.def.color;
      ctx.beginPath();
      ctx.arc(x0 + kart.x * sx, y0 + kart.y * sy, kart.isPlayer ? 5 : 3.6, 0, 7);
      ctx.fill();
      if (kart.isPlayer) { ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke(); }
    }
    ctx.restore();
    void cam;
  }

  function draw() {
    const p = race.player;
    // Camera leads the player slightly in the facing direction, clamped to the field.
    const lead = 70;
    const cam = {
      w: canvas.width, h: canvas.height,
      x: Math.max(0, Math.min(1600 - canvas.width,
        p.x + Math.cos(p.angle) * lead - canvas.width / 2)),
      y: Math.max(0, Math.min(1000 - canvas.height,
        p.y + Math.sin(p.angle) * lead - canvas.height / 2)),
    };
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    Track.draw(ctx, cam);
    Items.draw(ctx, race.time);
    // Draw in progress order so leaders sit on top in a pile-up.
    for (const kart of [...race.karts].sort((a, b) => a.progress - b.progress)) {
      Karts.drawKart(ctx, kart, race.time);
    }
    ctx.restore();

    // Warm sunset vignette over the whole frame.
    const vg = ctx.createRadialGradient(
      canvas.width / 2, canvas.height / 2, canvas.height * 0.42,
      canvas.width / 2, canvas.height / 2, canvas.height * 0.95);
    vg.addColorStop(0, "rgba(255,140,60,0)");
    vg.addColorStop(1, "rgba(80,20,60,0.34)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    drawMinimap(cam);
    updateHud();
  }

  function updateHud() {
    const place = standings().indexOf(race.player) + 1;
    hud.position.textContent = ordinal(place);
    hud.lap.textContent = `Lap ${race.player.lap}/${LAPS}`;
    hud.time.textContent = fmtTime(race.time);
    hud.item.textContent = "Item: " +
      (race.player.item === "turbo" ? "🚀 Turbo (Space)"
        : race.player.item === "banana" ? "🍌 Banana (Space)" : "—");
    hud.speed.textContent = Math.round(Math.abs(race.player.speed) * 0.62) + " km/h";

    if (race.state === "countdown") {
      hud.banner.textContent = race.countdown > 0.6 ? String(Math.ceil(race.countdown - 0.6)) : "GO!";
    } else if (race.time < race.bannerUntil) {
      hud.banner.textContent = race.bannerText || "GO!";
    } else if (race.state === "racing" && !race.player.finished &&
               Math.abs(Karts.angleDiff(race.player.angle,
                 Track.pts[race.player.lastIndex].angle)) > 2.4 &&
               race.player.speed > 40) {
      hud.banner.textContent = "Wrong Way!";
    } else if (race.paused) {
      hud.banner.textContent = "Paused";
    } else {
      hud.banner.textContent = "";
    }
  }

  addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === "Space" && race.state === "racing") Items.useItem(race.player);
    if (e.code === "KeyP") race.paused = !race.paused;
    if (e.code === "KeyR") newRace();
  });
  addEventListener("keyup", (e) => { keys[e.code] = false; });

  newRace();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
