(() => {
  "use strict";

  const STORAGE_KEY = "santa-dev-record";
  const GRAVITY = 2450;
  const JUMP_V = -790;
  const BASE_SPEED = 280;

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const overlay = document.getElementById("overlay");
  const headline = document.getElementById("headline");
  const message = document.getElementById("message");
  const result = document.getElementById("result");
  const hint = document.getElementById("hint");
  const restartBtn = document.getElementById("restart");
  const scoreEl = document.getElementById("score");
  const metaEl = document.getElementById("meta");
  const bestEl = document.getElementById("best");
  const toastEl = document.getElementById("toast");

  const readyMessage =
    "Salta los bugs que vienen de frente y recoge estrellas.<br>Cada 10 estrellas, la velocidad sube.";

  let viewW = 800;
  let viewH = 600;
  let state = "ready";
  let last = 0;
  let distance = 0;
  let stars = 0;
  let points = 0;
  let speedTier = 0;
  let best = loadBest();
  let bestAtStart = best;
  let santaX = 160;
  let santaY = 400;
  let vy = 0;
  let grounded = true;
  let coyote = 0;
  let jumpBuffer = 0;
  let runTime = 0;
  let spawnBugIn = 1.5;
  let spawnStarIn = 0.45;
  let fall = 0;
  let squash = 0;
  let entities = [];
  let flakes = [];
  let pines = [];
  let sparks = [];
  let toastTimer = 0;
  let flash = 0;

  bestEl.textContent = format(best);

  function loadBest() {
    try {
      const n = Number(localStorage.getItem(STORAGE_KEY));
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    } catch (err) {
      return 0;
    }
  }

  function saveBest(n) {
    try {
      localStorage.setItem(STORAGE_KEY, String(n));
    } catch (err) {
      /* private mode */
    }
  }

  function format(n) {
    return n.toLocaleString("es-ES");
  }

  function scale() {
    return Math.max(0.62, Math.min(1.25, viewH / 680));
  }

  function speed() {
    return BASE_SPEED * (1 + speedTier * 0.2);
  }

  function groundY() {
    return viewH * 0.8;
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = canvas.clientWidth || window.innerWidth;
    viewH = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.floor(viewW * dpr));
    canvas.height = Math.max(1, Math.floor(viewH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layoutScenery();
    if (santaY > groundY() || state !== "playing") {
      santaY = groundY();
      vy = 0;
      grounded = true;
    }
  }

  function layoutScenery() {
    flakes = [];
    const count = Math.round(Math.min(110, Math.max(50, (viewW * viewH) / 14000)));
    for (let i = 0; i < count; i++) flakes.push(makeFlake(true));

    pines = [];
    const span = viewW + 160;
    const step = 78;
    for (let x = 0; x < span; x += step) {
      pines.push({
        x: x + Math.random() * 16,
        h: 64 + Math.random() * 110,
        layer: Math.random() < 0.45 ? 0.18 : 0.4,
        shade: Math.random() < 0.5 ? 0 : 1,
      });
    }
  }

  function makeFlake(anywhere) {
    return {
      x: Math.random() * viewW,
      y: anywhere ? Math.random() * viewH : -8,
      r: 1.2 + Math.random() * 3.1,
      vy: 28 + Math.random() * 70,
      drift: Math.random() * Math.PI * 2,
      front: Math.random() > 0.72,
    };
  }

  function resetRun() {
    stars = 0;
    points = 0;
    speedTier = 0;
    distance = 0;
    entities = [];
    sparks = [];
    vy = 0;
    grounded = true;
    coyote = 0.12;
    jumpBuffer = 0;
    runTime = 0;
    spawnBugIn = 1.45;
    spawnStarIn = 0.35;
    fall = 0;
    squash = 0;
    flash = 0;
    santaY = groundY();
    bestAtStart = best;
    updateHud();
  }

  function begin() {
    resetRun();
    state = "playing";
    overlay.hidden = true;
    overlay.className = "ready";
    headline.hidden = true;
    result.hidden = true;
    restartBtn.hidden = true;
    hint.hidden = false;
    message.innerHTML = readyMessage;
  }

  function die() {
    if (state !== "playing") return;
    state = "dead";
    flash = 1;
    if (points > best) {
      best = points;
      saveBest(best);
      bestEl.textContent = format(best);
    }
    const record = points > bestAtStart;
    headline.hidden = false;
    headline.textContent = record ? "¡Nuevo récord!" : "Fin de la ronda";
    message.textContent = "Un bug se te cruzó en el camino.";
    result.hidden = false;
    result.textContent = `${format(points)} puntos · ${stars} estrellas`;
    hint.hidden = true;
    restartBtn.hidden = false;
    overlay.className = "dead";
    overlay.hidden = false;
    restartBtn.focus();
  }

  function bufferJump() {
    jumpBuffer = 0.14;
  }

  function doJump() {
    vy = JUMP_V;
    grounded = false;
    coyote = 0;
    jumpBuffer = 0;
    squash = -0.12;
  }

  function updateHud() {
    scoreEl.textContent = format(points);
    metaEl.textContent = `${stars} estrellas · velocidad ${speedTier + 1}`;
    bestEl.textContent = format(best);
  }

  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1200);
  }

  function spawnBug() {
    const s = scale();
    entities.push({
      type: "bug",
      x: viewW + 60,
      y: groundY(),
      w: 54 * s,
      h: 38 * s,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function spawnStar() {
    const s = scale();
    let lift = (48 + Math.random() * 120) * s;
    const x = viewW + 40;
    const tooClose = entities.some(
      (e) => e.type === "bug" && Math.abs(e.x - x) < 110 * s && lift < 96 * s
    );
    if (tooClose) lift = 130 * s;
    entities.push({
      type: "star",
      x,
      y: groundY() - lift,
      r: 15 * s,
      phase: Math.random() * Math.PI * 2,
    });
  }

  function santaBox() {
    const s = scale();
    return {
      x: santaX - 8 * s,
      y: santaY - 74 * s,
      w: 34 * s,
      h: 64 * s,
    };
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function collectStar(star) {
    stars += 1;
    points = stars * 100;
    if (points > best) {
      best = points;
      saveBest(best);
    }
    const tier = Math.floor(stars / 10);
    if (tier > speedTier) {
      speedTier = tier;
      toast("¡Más rápido!");
    }
    updateHud();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      sparks.push({
        x: star.x,
        y: star.y,
        vx: Math.cos(a) * (60 + Math.random() * 80),
        vy: Math.sin(a) * (60 + Math.random() * 80),
        life: 0.45,
      });
    }
  }

  function update(dt) {
    const moving = state === "playing";
    runTime += dt;
    squash += (0 - squash) * Math.min(1, dt * 8);

    for (const flake of flakes) {
      flake.y += flake.vy * dt;
      flake.x += Math.sin(runTime + flake.drift) * 16 * dt;
      if (moving) flake.x -= speed() * 0.15 * dt;
      if (flake.y > viewH + 8) {
        flake.y = -8;
        flake.x = Math.random() * viewW;
      }
      if (flake.x < -10) flake.x = viewW + 10;
      if (flake.x > viewW + 10) flake.x = -10;
    }

    for (const spark of sparks) {
      spark.life -= dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 280 * dt;
    }
    sparks = sparks.filter((s) => s.life > 0);

    if (flash > 0) flash = Math.max(0, flash - dt * 1.6);

    santaX = Math.max(78, viewW * 0.18);

    if (!moving) {
      if (state === "dead") fall = Math.min(1, fall + dt * 2.4);
      else santaY = groundY();
      return;
    }

    if (jumpBuffer > 0) jumpBuffer -= dt;
    vy += GRAVITY * dt;
    santaY += vy * dt;
    const gY = groundY();
    if (santaY >= gY) {
      if (!grounded) squash = 0.16;
      santaY = gY;
      vy = 0;
      grounded = true;
      coyote = 0.12;
    } else {
      grounded = false;
      coyote -= dt;
    }
    if (jumpBuffer > 0 && (grounded || coyote > 0)) doJump();

    const spd = speed();
    distance += spd * dt;

    spawnBugIn -= dt;
    if (spawnBugIn <= 0) {
      spawnBug();
      const air = (2 * Math.abs(JUMP_V)) / GRAVITY;
      const tightness = Math.max(0.98, 1.22 - speedTier * 0.045);
      const gap = spd * air * tightness + 210 * scale();
      spawnBugIn = gap / spd;
    }

    spawnStarIn -= dt;
    if (spawnStarIn <= 0) {
      spawnStar();
      spawnStarIn = 0.55 + Math.random() * 0.55;
    }

    for (const ent of entities) {
      ent.x -= spd * dt;
      ent.phase += dt * 6;
    }

    const box = santaBox();
    const pad = 5 * scale();
    for (let i = entities.length - 1; i >= 0; i--) {
      const ent = entities[i];
      if (ent.type === "star") {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h * 0.42;
        const dx = cx - ent.x;
        const dy = cy - ent.y;
        const reach = ent.r + 20 * scale();
        if (dx * dx + dy * dy <= reach * reach) {
          entities.splice(i, 1);
          collectStar(ent);
        }
      }
    }

    for (const ent of entities) {
      if (ent.type !== "bug") continue;
      const bug = {
        x: ent.x - ent.w / 2 + pad,
        y: ent.y - ent.h + pad,
        w: ent.w - pad * 2,
        h: ent.h - pad * 2,
      };
      if (overlaps(box, bug)) {
        die();
        break;
      }
    }

    entities = entities.filter((e) => e.x > -120);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPine(x, ground, h, shade) {
    const colors = shade ? ["#0c4636", "#145c45"] : ["#083228", "#0d4032"];
    for (let i = 0; i < 3; i++) {
      const top = ground - h + i * h * 0.2;
      const half = h * (0.16 + i * 0.07);
      const bot = top + h * 0.4;
      ctx.fillStyle = colors[i % 2];
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + half, bot);
      ctx.lineTo(x - half, bot);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.moveTo(x, ground - h - 2);
    ctx.lineTo(x + 9, ground - h + 14);
    ctx.lineTo(x - 9, ground - h + 14);
    ctx.closePath();
    ctx.fill();
  }

  function drawCabin(x, ground) {
    const w = 78;
    const h = 50;
    const y = ground - h - 6;
    ctx.fillStyle = "#c41e3a";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.moveTo(x - 10, y + 2);
    ctx.lineTo(x + w / 2, y - 30);
    ctx.lineTo(x + w + 10, y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e8b84a";
    ctx.fillRect(x + 12, y + 14, 16, 16);
    ctx.fillRect(x + 48, y + 14, 16, 16);
    ctx.fillStyle = "#0f3b2d";
    ctx.fillRect(x + 32, y + 24, 14, 26);
  }

  function drawStarShape(cx, cy, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const outer = rot + (i * Math.PI * 2) / 5 - Math.PI / 2;
      const inner = outer + Math.PI / 5;
      ctx.lineTo(cx + Math.cos(outer) * r, cy + Math.sin(outer) * r);
      ctx.lineTo(cx + Math.cos(inner) * r * 0.42, cy + Math.sin(inner) * r * 0.42);
    }
    ctx.closePath();
  }

  function drawBug(ent) {
    const wiggle = Math.sin(ent.phase) * 3;
    ctx.save();
    ctx.translate(ent.x, ent.y);
    ctx.fillStyle = "rgba(6, 36, 27, 0.28)";
    ctx.beginPath();
    ctx.ellipse(0, -2, ent.w * 0.42, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#0f3b2d";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const lx = -ent.w * 0.22 + i * ent.w * 0.22;
      ctx.beginPath();
      ctx.moveTo(lx, -ent.h * 0.45);
      ctx.lineTo(lx - 10, -ent.h * 0.12 + wiggle);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(lx, -ent.h * 0.45);
      ctx.lineTo(lx + 8, -ent.h * 0.08 - wiggle);
      ctx.stroke();
    }

    ctx.fillStyle = "#c41e3a";
    ctx.beginPath();
    ctx.ellipse(0, -ent.h * 0.48, ent.w * 0.46, ent.h * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.ellipse(2, -ent.h * 0.4, ent.w * 0.2, ent.h * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#7d1024";
    ctx.beginPath();
    ctx.arc(ent.w * 0.28, -ent.h * 0.62, ent.h * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(ent.w * 0.34, -ent.h * 0.68, 3.2, 0, Math.PI * 2);
    ctx.arc(ent.w * 0.22, -ent.h * 0.56, 2.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#e8b84a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ent.w * 0.16, -ent.h * 0.78);
    ctx.lineTo(ent.w * 0.02, -ent.h * 1.05);
    ctx.moveTo(ent.w * 0.34, -ent.h * 0.78);
    ctx.lineTo(ent.w * 0.48, -ent.h * 1.08);
    ctx.stroke();
    ctx.fillStyle = "#e8b84a";
    ctx.beginPath();
    ctx.arc(ent.w * 0.02, -ent.h * 1.05, 3, 0, Math.PI * 2);
    ctx.arc(ent.w * 0.48, -ent.h * 1.08, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSanta() {
    const s = scale();
    const run = state === "playing" ? runTime * (10 + speedTier) : runTime * 2;
    const leg = state === "playing" && grounded ? Math.sin(run) * 7 : grounded ? Math.sin(run) * 2 : 5;
    ctx.save();
    ctx.translate(santaX, santaY);
    const tilt = fall * 1.15;
    ctx.rotate(tilt);
    const stretch = vy < -40 ? -0.08 : 0;
    ctx.scale(s * (1 + squash), s * (1 - squash + stretch));

    ctx.fillStyle = "rgba(6, 36, 27, 0.3)";
    ctx.beginPath();
    ctx.ellipse(0, 0, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#1a120c";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-2, -20);
    ctx.lineTo(-8 + leg, -2);
    ctx.lineTo(2 + leg, -2);
    ctx.moveTo(4, -20);
    ctx.lineTo(10 - leg, -2);
    ctx.lineTo(20 - leg, -2);
    ctx.stroke();

    ctx.fillStyle = "#c41e3a";
    roundRect(-20, -58, 40, 40, 12);
    ctx.fill();
    ctx.fillStyle = "#fff8e7";
    ctx.fillRect(-20, -28, 8, 10);
    ctx.fillRect(4, -28, 8, 10);
    ctx.fillRect(12, -28, 8, 10);

    ctx.fillStyle = "#1a120c";
    ctx.fillRect(-20, -40, 40, 7);
    ctx.fillStyle = "#e8b84a";
    roundRect(-5, -42, 10, 11, 2);
    ctx.fill();

    ctx.strokeStyle = "#c41e3a";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(14, -50);
    ctx.quadraticCurveTo(30, -40, 24, -30 + Math.sin(run) * 3);
    ctx.stroke();
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(24, -30 + Math.sin(run) * 3, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(2, -64, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, -60);
    ctx.quadraticCurveTo(2, -34, 16, -58);
    ctx.quadraticCurveTo(2, -48, -12, -60);
    ctx.fill();

    ctx.fillStyle = "#f3d2b5";
    ctx.beginPath();
    ctx.arc(8, -66, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c41e3a";
    ctx.beginPath();
    ctx.arc(12, -64, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0f3b2d";
    ctx.fillRect(10, -70, 3, 3);

    ctx.fillStyle = "#c41e3a";
    ctx.beginPath();
    ctx.moveTo(-14, -74);
    ctx.lineTo(18, -72);
    ctx.lineTo(6, -100);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff8e7";
    roundRect(-16, -78, 36, 8, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(6, -100, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFlakes(front) {
    ctx.fillStyle = "#fff8e7";
    for (const flake of flakes) {
      if (flake.front !== front) continue;
      ctx.globalAlpha = flake.front ? 0.95 : 0.55;
      ctx.beginPath();
      ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function draw() {
    const gY = groundY();
    const sky = ctx.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, "#1c6d52");
    sky.addColorStop(0.42, "#0f3b2d");
    sky.addColorStop(1, "#0a2c22");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, viewW, viewH);

    const mx = viewW * 0.84;
    const my = viewH * 0.16;
    const moonR = 34 * scale();
    const glow = ctx.createRadialGradient(mx, my, moonR * 0.2, mx, my, moonR * 3.2);
    glow.addColorStop(0, "rgba(232, 184, 74, 0.35)");
    glow.addColorStop(1, "rgba(232, 184, 74, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, moonR * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff8e7";
    ctx.beginPath();
    ctx.arc(mx, my, moonR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#08342a";
    ctx.beginPath();
    ctx.moveTo(0, gY);
    for (let x = 0; x <= viewW; x += 16) {
      const y =
        gY -
        78 * scale() -
        Math.sin((x + distance * 0.08) * 0.008) * 26 -
        Math.sin((x + distance * 0.08) * 0.0022) * 36;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(viewW, viewH);
    ctx.lineTo(0, viewH);
    ctx.closePath();
    ctx.fill();

    const span = viewW + 200;
    const cabinX = ((span * 0.55 - distance * 0.22) % span + span) % span - 90;
    drawCabin(cabinX, gY - 70 * scale());

    for (const pine of pines) {
      const x = ((pine.x - distance * pine.layer) % span + span) % span - 50;
      drawPine(x, gY - 8, pine.h * Math.min(scale(), 1), pine.shade);
    }

    drawFlakes(false);

    ctx.fillStyle = "#c41e3a";
    ctx.fillRect(0, gY - 16, viewW, 6);
    ctx.fillStyle = "#e8b84a";
    ctx.fillRect(0, gY - 10, viewW, 4);
    ctx.fillStyle = "#fff8e7";
    ctx.fillRect(0, gY - 6, viewW, viewH - gY + 8);
    ctx.fillStyle = "#fff8e7";
    const moundShift = -((distance * 1.05) % 48);
    for (let x = -48; x < viewW + 48; x += 48) {
      ctx.beginPath();
      ctx.arc(x + moundShift, gY - 4, 28, Math.PI, 0);
      ctx.fill();
    }

    for (const ent of entities) {
      if (ent.type !== "star") continue;
      ctx.save();
      ctx.translate(ent.x, ent.y + Math.sin(ent.phase) * 3);
      ctx.rotate(Math.sin(ent.phase) * 0.2);
      ctx.fillStyle = "#e8b84a";
      drawStarShape(0, 0, ent.r, 0);
      ctx.fill();
      ctx.fillStyle = "#fff8e7";
      drawStarShape(0, 0, ent.r * 0.45, 0);
      ctx.fill();
      ctx.restore();
    }

    for (const ent of entities) {
      if (ent.type === "bug") drawBug(ent);
    }

    drawSanta();

    ctx.fillStyle = "#e8b84a";
    for (const spark of sparks) {
      ctx.globalAlpha = Math.max(0, spark.life / 0.45);
      ctx.beginPath();
      ctx.arc(spark.x, spark.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawFlakes(true);

    if (flash > 0) {
      ctx.fillStyle = `rgba(196, 30, 58, ${flash * 0.35})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  function frame(ts) {
    if (!last) last = ts;
    const dt = Math.min(0.034, (ts - last) / 1000);
    last = ts;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resize);

  window.addEventListener("keydown", (e) => {
    if (e.code !== "Space" && e.code !== "ArrowUp") return;
    e.preventDefault();
    if (e.repeat) return;
    if (state === "dead") {
      begin();
      return;
    }
    if (state === "ready") {
      begin();
      return;
    }
    bufferJump();
  });

  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest("#restart, .back")) return;
    if (state === "dead") return;
    if (state === "ready") {
      begin();
      return;
    }
    bufferJump();
  });

  restartBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    begin();
  });

  window.addEventListener("contextmenu", (e) => e.preventDefault());

  resize();
  updateHud();
  requestAnimationFrame(frame);
})();
