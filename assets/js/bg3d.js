/*
 * Фон всего сайта: каркасные 3D-фигуры и частицы в пространстве.
 * Своя маленькая перспективная проекция на canvas 2D — без библиотек и внешних CDN.
 * Прокрутка страницы двигает камеру вниз сквозь сцену (ближние фигуры уезжают быстрее дальних),
 * мышь слегка поворачивает камеру. Когда вкладка скрыта — не рисует.
 * При prefers-reduced-motion фигуры не вращаются, кадр перерисовывается только при прокрутке.
 */
(() => {
  const cv = document.getElementById('bg-3d');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ACCENT = '200,240,49';

  // ---------- Геометрия ----------
  const edgesByDistance = (v, d) => {
    const e = [];
    for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
      const dx = v[i][0] - v[j][0], dy = v[i][1] - v[j][1], dz = v[i][2] - v[j][2];
      if (Math.abs(Math.hypot(dx, dy, dz) - d) < 0.01) e.push([i, j]);
    }
    return e;
  };
  const norm = (v, r = 1) => v.map((p) => { const l = Math.hypot(...p); return p.map((c) => (c / l) * r); });

  const phi = (1 + Math.sqrt(5)) / 2;
  const icoRaw = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) icoRaw.push([0, a, b], [a, b, 0], [b, 0, a]);
  const cubeRaw = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) cubeRaw.push([x, y, z]);
  const octaRaw = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const tetraRaw = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];

  const torus = (R = 1, r = 0.34, a = 18, b = 7) => {
    const v = [], e = [];
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) {
      const u = (i / a) * Math.PI * 2, w = (j / b) * Math.PI * 2;
      v.push([(R + r * Math.cos(w)) * Math.cos(u), r * Math.sin(w), (R + r * Math.cos(w)) * Math.sin(u)]);
      const id = i * b + j;
      e.push([id, ((i + 1) % a) * b + j], [id, i * b + ((j + 1) % b)]);
    }
    return { v, e };
  };

  const SHAPES = {
    ico: { v: norm(icoRaw), e: edgesByDistance(icoRaw, 2).map((x) => x) },
    cube: { v: norm(cubeRaw), e: edgesByDistance(cubeRaw, 2) },
    octa: { v: octaRaw, e: edgesByDistance(octaRaw, Math.SQRT2) },
    tetra: { v: norm(tetraRaw), e: edgesByDistance(tetraRaw, 2 * Math.SQRT2) },
    torus: torus(),
  };

  // ---------- Сцена ----------
  // Мир: 1 экран по высоте = 10 единиц по Y. Камера смотрит вдоль +Z.
  const UNITS_PER_SCREEN = 10;
  let W = 0, H = 0, dpr = 1, f = 1, worldH = 40;
  let objects = [], particles = [];
  const rand = (a, b) => a + Math.random() * (b - a);
  const kinds = ['ico', 'torus', 'cube', 'octa', 'ico', 'tetra', 'torus', 'octa'];

  const build = () => {
    const mobile = W < 720;
    worldH = (document.documentElement.scrollHeight / H) * UNITS_PER_SCREEN + 12;
    objects = [];
    const count = Math.round(worldH / (mobile ? 7 : 4.2));
    for (let i = 0; i < count; i++) {
      const z = rand(9, 26);
      const side = i % 2 ? 1 : -1;
      const halfW = (z / f) * (W / 2);               // половина ширины экрана в мировых единицах на этой глубине
      objects.push({
        shape: SHAPES[kinds[i % kinds.length]],
        x: side * halfW * rand(mobile ? 0.6 : 0.62, 1.02),
        y: -i * (worldH / count) - rand(0, 3),
        z,
        s: rand(1.2, 2.6) * (mobile ? 0.8 : 1),
        rx: rand(0, 6.28), ry: rand(0, 6.28),
        vx: rand(-0.12, 0.12), vy: rand(0.08, 0.22) * (Math.random() < 0.5 ? -1 : 1),
        bob: rand(0, 6.28),
      });
    }
    particles = [];
    const pc = Math.round(worldH * (mobile ? 5 : 10));
    for (let i = 0; i < pc; i++) {
      const z = rand(4, 34);
      const halfW = (z / f) * (W / 2);
      particles.push({ x: rand(-halfW * 1.1, halfW * 1.1), y: -rand(-6, worldH), z, tw: rand(0, 6.28) });
    }
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    f = Math.min(W, H) * 1.1;
    build();
  };

  // ---------- Камера и рендер ----------
  let t = 0, camY = 0, targetY = 0, mx = 0, my = 0, yaw = 0, pitch = 0;
  const readScroll = () => { targetY = -(window.scrollY / H) * UNITS_PER_SCREEN; };

  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const project = (x, y, z) => {
      // поворот камеры (рысканье, затем тангаж)
      let X = x * cyw - z * syw, Z = x * syw + z * cyw;
      const Y = (y - camY) * cp - Z * sp; Z = (y - camY) * sp + Z * cp;
      if (Z < 0.5) return null;
      return [W / 2 + (X / Z) * f, H / 2 - (Y / Z) * f, Z];
    };

    // частицы
    for (const p of particles) {
      const q = project(p.x, p.y, p.z);
      if (!q || q[1] < -10 || q[1] > H + 10) continue;
      const a = Math.max(0, 1 - q[2] / 36) * (0.55 + 0.4 * Math.sin(t * 1.3 + p.tw));
      const r = Math.max(1, 4 / q[2] * 2.4);
      ctx.fillStyle = `rgba(${ACCENT},${a.toFixed(3)})`;
      ctx.fillRect(q[0] - r / 2, q[1] - r / 2, r, r);
    }

    // фигуры: дальние сначала
    const sorted = objects.slice().sort((a, b) => b.z - a.z);
    for (const o of sorted) {
      const dy = o.y - camY;
      if (dy > 14 || dy < -14) continue;           // далеко за пределами кадра
      const rx = o.rx + t * o.vx, ry = o.ry + t * o.vy;
      const crx = Math.cos(rx), srx = Math.sin(rx), cry = Math.cos(ry), sry = Math.sin(ry);
      const by = Math.sin(t * 0.6 + o.bob) * 0.35;
      const pts = o.shape.v.map(([x, y, z]) => {
        x *= o.s; y *= o.s; z *= o.s;
        const y1 = y * crx - z * srx, z1 = y * srx + z * crx;
        const x2 = x * cry + z1 * sry, z2 = -x * sry + z1 * cry;
        return project(o.x + x2, o.y + by + y1, o.z + z2);
      });
      const depth = Math.max(0.12, 1 - o.z / 30);
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(${ACCENT},${(0.55 * depth).toFixed(3)})`;
      ctx.shadowColor = `rgba(${ACCENT},.55)`; ctx.shadowBlur = 10 * depth;
      ctx.beginPath();
      for (const [i, j] of o.shape.e) {
        const a = pts[i], b = pts[j];
        if (!a || !b) continue;
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (o.shape !== SHAPES.torus) {
        ctx.fillStyle = `rgba(${ACCENT},${(0.85 * depth).toFixed(3)})`;
        for (const p of pts) if (p) { const r = 2.4 * depth + 0.6; ctx.fillRect(p[0] - r / 2, p[1] - r / 2, r, r); }
      }
    }
  };

  let raf = 0, last = 0, running = false;
  const frame = (now) => {
    if (!running) return;
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
    last = now;
    if (!reduce) t += dt;
    camY += (targetY - camY) * Math.min(1, dt * 6 || 1);
    yaw += (mx * 0.12 - yaw) * Math.min(1, dt * 3);
    pitch += (my * 0.08 - pitch) * Math.min(1, dt * 3);
    draw();
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); };
  const stop = () => { running = false; cancelAnimationFrame(raf); };

  resize(); readScroll(); camY = targetY; draw();
  window.addEventListener('resize', () => { resize(); readScroll(); draw(); });
  window.addEventListener('load', () => { build(); draw(); });
  window.addEventListener('scroll', () => { readScroll(); if (reduce) { camY = targetY; draw(); } }, { passive: true });
  if (!reduce) {
    window.addEventListener('pointermove', (e) => {
      mx = e.clientX / W - 0.5; my = e.clientY / H - 0.5;
    }, { passive: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    start();
  }
})();
