/* RETINO — the live screen behind Formicaio.
 *
 * The plates are printed with a halftone press: coverage becomes dot area on a
 * lattice turned 15°. This file runs the same press on a moving field, so the
 * page is made of the same material as the plates.
 *
 * The field has two sources.
 *   - an ambient body: ridged noise, which draws veins like the stigmergy plate
 *   - pheromone: laid by a few wandering ants and by the visitor's cursor.
 *     It evaporates and spreads, and the ants follow it, so trails form,
 *     reinforce and fade. The visitor is one more ant.
 *
 * Window API: Retino.start(canvas), Retino.mode(name), Retino.burst(x, y)
 */
(function () {
  'use strict';

  const ANGLE = 15 * Math.PI / 180;
  const PITCH = 11;            // css px between dot centres
  const CELL = 8;              // pheromone grid, css px per cell
  const FPS = 30;

  const MODES = {
    //          ambient  ink        second ink   ants  ground (for clearing)
    landing: { amb: 0.75, ink: '#82c143', hot: '#e0483c', ants: 18, clear: '#050504' },
    dialogo: { amb: 0.0,  ink: '#82c143', hot: '#e0483c', ants: 8,  clear: '#000000' },
    chat:    { amb: 0.0,  ink: '#82c143', hot: '#e0483c', ants: 6,  clear: '#000000' },
    fine:    { amb: 0.0,  ink: '#25211e', hot: '#e94a37', ants: 10, clear: '#ffffff' },
  };

  let cv, ctx, W = 0, H = 0, dpr = 1;
  let px = new Float32Array(0), py = new Float32Array(0), n = 0;
  let gw = 0, gh = 0, phe = new Float32Array(0), tmp = new Float32Array(0);
  let mode = MODES.landing, modeName = 'landing', ambNow = mode.amb;
  let ants = [];
  let last = 0, t0 = performance.now(), frame = 0, running = false;
  let pointer = null;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- noise: hashed value noise, smooth, cheap ---------------------------- */
  function hash(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177 | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // ridged: the creases of the noise become veins
  function veins(x, y, t) {
    const n1 = vnoise(x * 0.0058 + t * 0.020, y * 0.0058 - t * 0.013);
    const n2 = vnoise(x * 0.0150 - t * 0.031, y * 0.0150 + t * 0.017);
    let r = 1 - Math.abs(2 * (n1 * 0.72 + n2 * 0.28) - 1);
    r = (r - 0.8) / 0.2;            // keep only the crests: thin veins, black between
    if (r <= 0) return 0;
    return r * r * (3 - 2 * r);
  }

  /* ---- geometry ------------------------------------------------------------ */
  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // lattice turned 15°, covering the viewport
    const cos = Math.cos(ANGLE), sin = Math.sin(ANGLE);
    const R = Math.hypot(W, H) / 2 + PITCH, cx = W / 2, cy = H / 2;
    const xs = [], ys = [];
    for (let v = -R; v <= R; v += PITCH) {
      for (let u = -R; u <= R; u += PITCH) {
        const x = cx + u * cos - v * sin, y = cy + u * sin + v * cos;
        if (x > -PITCH && x < W + PITCH && y > -PITCH && y < H + PITCH) { xs.push(x); ys.push(y); }
      }
    }
    px = Float32Array.from(xs); py = Float32Array.from(ys); n = xs.length;

    const ow = gw, oh = gh, old = phe;
    gw = Math.ceil(W / CELL) + 1; gh = Math.ceil(H / CELL) + 1;
    phe = new Float32Array(gw * gh); tmp = new Float32Array(gw * gh);
    for (let j = 0; j < Math.min(oh, gh); j++)
      for (let i = 0; i < Math.min(ow, gw); i++) phe[j * gw + i] = old[j * ow + i];
  }

  /* ---- pheromone ----------------------------------------------------------- */
  function deposit(x, y, amount, radius) {
    const r = radius / CELL, ci = x / CELL, cj = y / CELL;
    const i0 = Math.max(0, Math.floor(ci - r)), i1 = Math.min(gw - 1, Math.ceil(ci + r));
    const j0 = Math.max(0, Math.floor(cj - r)), j1 = Math.min(gh - 1, Math.ceil(cj + r));
    const r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d2 = (i - ci) * (i - ci) + (j - cj) * (j - cj);
      if (d2 < r2) {
        const k = j * gw + i;
        phe[k] = Math.min(1.2, phe[k] + amount * (1 - d2 / r2));
      }
    }
  }
  function sample(x, y) {
    const i = Math.round(x / CELL), j = Math.round(y / CELL);
    if (i < 0 || j < 0 || i >= gw || j >= gh) return 0;
    return phe[j * gw + i];
  }
  function evaporate() {
    // spread a little, then let it go
    for (let j = 1; j < gh - 1; j++) for (let i = 1; i < gw - 1; i++) {
      const k = j * gw + i;
      tmp[k] = phe[k] * 0.6 + (phe[k - 1] + phe[k + 1] + phe[k - gw] + phe[k + gw]) * 0.1;
    }
    const keep = still ? 0.9 : 0.982;
    for (let k = 0; k < phe.length; k++) phe[k] = tmp[k] * keep;
  }

  /* ---- ants: sense ahead-left, ahead, ahead-right; turn towards the scent --- */
  function spawnAnts(count) {
    while (ants.length < count) ants.push({
      x: Math.random() * W, y: Math.random() * H,
      a: Math.random() * Math.PI * 2,
      s: 1.1 + Math.random() * 0.9,
    });
    ants.length = count;
  }
  function walk() {
    const look = 22, spread = 0.6;
    for (const ant of ants) {
      const l = sample(ant.x + Math.cos(ant.a - spread) * look, ant.y + Math.sin(ant.a - spread) * look);
      const c = sample(ant.x + Math.cos(ant.a) * look, ant.y + Math.sin(ant.a) * look);
      const r = sample(ant.x + Math.cos(ant.a + spread) * look, ant.y + Math.sin(ant.a + spread) * look);
      if (l > c && l > r) ant.a -= 0.22; else if (r > c && r > l) ant.a += 0.22;
      ant.a += (Math.random() - 0.5) * 0.35;
      ant.x += Math.cos(ant.a) * ant.s; ant.y += Math.sin(ant.a) * ant.s;
      if (ant.x < 0) ant.x += W; else if (ant.x > W) ant.x -= W;
      if (ant.y < 0) ant.y += H; else if (ant.y > H) ant.y -= H;
      deposit(ant.x, ant.y, 0.05, 8);
    }
  }

  /* ---- the press ----------------------------------------------------------- */
  function print(t) {
    ctx.clearRect(0, 0, W, H);
    const half = PITCH * 0.5;
    const amb = ambNow;
    const pathInk = new Path2D(), pathHot = new Path2D();
    for (let k = 0; k < n; k++) {
      const x = px[k], y = py[k];
      const trail = sample(x, y);
      let cov = trail;
      if (amb > 0.01) cov = Math.max(cov, veins(x, y, t) * amb);
      if (cov < 0.05) continue;
      if (cov > 1) cov = 1;
      const r = half * Math.sqrt(cov);          // area, not radius, follows coverage
      const p = trail > 0.75 ? pathHot : pathInk; // red only where the trail is fresh
      p.moveTo(x + r, y);
      p.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = mode.ink; ctx.fill(pathInk);
    ctx.fillStyle = mode.hot; ctx.fill(pathHot);
  }

  function tick(now) {
    if (!running) return;
    requestAnimationFrame(tick);
    if (now - last < 1000 / FPS) return;
    last = now; frame++;
    const t = (now - t0) / 1000;
    ambNow += (mode.amb - ambNow) * 0.04;      // ease between scenes
    walk();
    if (frame % 2 === 0) evaporate();
    print(t);
  }

  function onMove(e) {
    const x = e.clientX, y = e.clientY;
    if (pointer) {
      // lay the trail along the whole segment, not only where the event landed
      const dx = x - pointer.x, dy = y - pointer.y, d = Math.hypot(dx, dy);
      const steps = Math.min(24, Math.ceil(d / 6));
      for (let s = 1; s <= steps; s++) deposit(pointer.x + dx * s / steps, pointer.y + dy * s / steps, 0.22, 26);
    }
    pointer = { x, y };
    if (still) print((performance.now() - t0) / 1000);
  }

  const Retino = {
    start(canvas) {
      cv = canvas; ctx = cv.getContext('2d');
      layout(); spawnAnts(mode.ants);
      // seed a few trails so the first frame is not empty
      for (let s = 0; s < 120; s++) walk();
      window.addEventListener('resize', layout);
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerleave', () => { pointer = null; });
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) running = false;
        else if (!still && !running) { running = true; requestAnimationFrame(tick); }
      });
      if (still) { ambNow = mode.amb; print(0); return; }
      running = true; requestAnimationFrame(tick);
    },
    mode(name) {
      if (!MODES[name] || name === modeName) return;
      modeName = name; mode = MODES[name];
      spawnAnts(mode.ants);
      if (still) { ambNow = mode.amb; print(0); }
    },
    burst(x, y) { deposit(x, y, 0.8, 60); },
  };
  window.Retino = Retino;
})();
