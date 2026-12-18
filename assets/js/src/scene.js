// 3D-сцена главной страницы TKPLabs.
// Исходник. Собранный файл — assets/js/scene.js (см. assets/js/src/README.md).
import {
  WebGLRenderer, Scene, Color, Fog, PerspectiveCamera, PMREMGenerator,
  DirectionalLight, HemisphereLight, Mesh, Group, PlaneGeometry, CylinderGeometry,
  ShadowMaterial, MeshPhysicalMaterial, MeshBasicMaterial, Shape, ShapeGeometry,
  ExtrudeGeometry, SphereGeometry, TorusGeometry, CanvasTexture, SRGBColorSpace,
  Vector2, Vector3, Raycaster, NeutralToneMapping, PCFShadowMap,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const C = {
  studio: '#DADCE8',
  paper: '#F5F6FB',
  ink: '#14183A',
  muted: '#4A4F72',
  cobalt: '#2B44FF',
  lime: '#C8F031',
  pink: '#F4AFD3',
};

const root = document.documentElement;
const canvas = document.getElementById('scene');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Геометрия ----------
function rrShape(w, h, r) {
  const s = new Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// Скруглённая «плитка»: итоговые размеры w × h × (depth + 2·bevel)
function slab(w, h, depth, r, bevel) {
  const g = new ExtrudeGeometry(rrShape(w - bevel * 2, h - bevel * 2, Math.max(0.01, r - bevel)), {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 6, curveSegments: 16,
  });
  g.center();
  return g;
}

// Плоский скруглённый экран с UV 0..1
function screenGeo(w, h, r) {
  const g = new ShapeGeometry(rrShape(w, h, r), 16);
  const uv = g.attributes.uv, pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  return g;
}

const clay = (color, extra = {}) => new MeshPhysicalMaterial({
  color, roughness: 0.42, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.28, ...extra,
});

// ---------- Рисование на canvas ----------
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrap(ctx, text, maxW) {
  const lines = [];
  for (const para of text.split('\n')) {
    if (!para) { lines.push(''); continue; }
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? line + ' ' + word : word;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = word; } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

const FONT_BODY = '"Onest", system-ui, sans-serif';
const FONT_DISPLAY = '"Unbounded", system-ui, sans-serif';

// Экран браузера: адресная строка + содержимое
const BW = 1024, BH = 672, BAR = 56;
function browserCanvas(url, drawContent) {
  const c = document.createElement('canvas');
  c.width = BW; c.height = BH;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, BW, BH);
  drawContent(ctx, BAR, BH - BAR);
  ctx.fillStyle = '#ECEEF6';
  ctx.fillRect(0, 0, BW, BAR);
  [C.pink, C.lime, '#B9BDD9'].forEach((col, i) => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(30 + i * 26, BAR / 2, 8, 0, Math.PI * 2); ctx.fill();
  });
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 120, 12, BW - 160, BAR - 24, 16); ctx.fill();
  ctx.fillStyle = C.muted;
  ctx.font = `500 19px ${FONT_BODY}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(url, 140, BAR / 2 + 1);
  return c;
}

// Макет «вашего сайта» для первого экрана
function drawMockSite(ctx, y0, h) {
  ctx.fillStyle = C.paper; ctx.fillRect(0, y0, BW, h);
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = C.ink;
  ctx.font = `800 26px ${FONT_DISPLAY}`;
  ctx.fillText('Ваш бренд', 56, y0 + 62);
  ctx.font = `500 19px ${FONT_BODY}`;
  ctx.fillStyle = C.muted;
  ['Меню', 'Цены', 'Контакты'].forEach((t, i) => ctx.fillText(t, 600 + i * 120, y0 + 60));
  ctx.fillStyle = C.ink;
  ctx.font = `800 62px ${FONT_DISPLAY}`;
  ctx.fillText('Ваш бизнес', 56, y0 + 190);
  ctx.fillText('в интернете', 56, y0 + 264);
  ctx.fillStyle = '#C6C9DC';
  roundRect(ctx, 56, y0 + 304, 400, 16, 8); ctx.fill();
  roundRect(ctx, 56, y0 + 334, 320, 16, 8); ctx.fill();
  ctx.fillStyle = C.cobalt;
  roundRect(ctx, 56, y0 + 388, 230, 64, 32); ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 22px ${FONT_BODY}`;
  ctx.fillText('Оставить заявку', 82, y0 + 427);
  // «Фото» справа
  ctx.fillStyle = C.lime; roundRect(ctx, 610, y0 + 120, 340, 340, 40); ctx.fill();
  ctx.fillStyle = C.pink; ctx.beginPath(); ctx.arc(780, y0 + 290, 110, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.cobalt; roundRect(ctx, 700, y0 + 380, 160, 50, 25); ctx.fill();
  ctx.fillStyle = '#D9DCEB';
  roundRect(ctx, 56, y0 + 500, 270, 90, 20); ctx.fill();
  roundRect(ctx, 346, y0 + 500, 270, 90, 20); ctx.fill();
  roundRect(ctx, 636, y0 + 500, 314, 90, 20); ctx.fill();
}

function drawCover(img) {
  return (ctx, y0, h) => {
    const s = Math.max(BW / img.naturalWidth, h / img.naturalHeight);
    const w = img.naturalWidth * s, ih = img.naturalHeight * s;
    ctx.drawImage(img, (BW - w) / 2, y0, w, ih);
  };
}

// ---------- Живой диалог с ботом на экране телефона ----------
const PW = 512, PH = 1072;
const CHAT = {
  menu: {
    title: 'TKPLabs',
    text: 'Здравствуйте! Меня зовут Арсений Шугаев. Я разрабатываю цифровые товары на заказ.\n\nВыберите раздел:',
    buttons: [['Услуги', 'Обо мне'], ['Портфолио', 'Контакты'], ['✍️ Написать мне']],
  },
  services: {
    title: 'Услуги',
    text: 'Сайты для бизнеса, Telegram-боты и приложения на Flutter, Kotlin и Swift.',
    buttons: [['✍️ Написать мне'], ['← Назад']],
  },
  portfolio: {
    title: 'Портфолио',
    text: 'Все работы собраны в канале TKPLabs: живые сайты, боты и новости разработки.',
    buttons: [['📢 Перейти в канал'], ['← Назад']],
  },
};
// Сценарий на 13 секунд: [время, экран, нажатая кнопка]
const CYCLE = 13;
function chatState(t) {
  const s = { start: t > 0.5, typing: t > 1.1 && t < 2.3, screen: null, pressed: null, since: 0 };
  if (t >= 2.3) { s.screen = 'menu'; s.since = t - 2.3; }
  if (t >= 4.3 && t < 4.8) s.pressed = 'Услуги';
  if (t >= 4.8) { s.screen = 'services'; s.since = t - 4.8; }
  if (t >= 7.6 && t < 8.1) s.pressed = '← Назад';
  if (t >= 8.1) { s.screen = 'menu'; s.since = t - 8.1; }
  if (t >= 10.0 && t < 10.5) s.pressed = 'Портфолио';
  if (t >= 10.5) { s.screen = 'portfolio'; s.since = t - 10.5; }
  return s;
}

function drawChat(ctx, t) {
  const st = chatState(t);
  ctx.fillStyle = '#17212B'; ctx.fillRect(0, 0, PW, PH);
  // шапка
  ctx.fillStyle = '#1F2C38'; ctx.fillRect(0, 0, PW, 150);
  ctx.fillStyle = C.lime; ctx.beginPath(); ctx.arc(70, 98, 32, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.ink; ctx.font = `800 28px ${FONT_DISPLAY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('T', 70, 100);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF'; ctx.font = `600 28px ${FONT_BODY}`; ctx.fillText('TKPLabs', 120, 86);
  ctx.fillStyle = '#7D95A8'; ctx.font = `400 22px ${FONT_BODY}`; ctx.fillText(st.typing ? 'печатает…' : 'бот', 120, 116);

  // блоки снизу вверх
  const blocks = [];
  const pad = 22, maxW = 380;
  ctx.font = `400 25px ${FONT_BODY}`;
  if (st.start) blocks.push({ kind: 'out', text: '/start' });
  if (st.typing) blocks.push({ kind: 'typing' });
  if (st.screen) blocks.push({ kind: 'in', data: CHAT[st.screen], since: st.since });

  // измерения
  const measured = blocks.map((b) => {
    if (b.kind === 'out') return { ...b, w: ctx.measureText(b.text).width + pad * 2, h: 64 };
    if (b.kind === 'typing') return { ...b, w: 110, h: 64 };
    ctx.font = `400 25px ${FONT_BODY}`;
    const lines = wrap(ctx, b.data.text, maxW - pad * 2);
    const textH = 40 + 34 + lines.length * 34 + 20;
    const btnH = b.data.buttons.length * 64;
    return { ...b, lines, w: maxW, h: textH, btnH };
  });
  const gap = 18;
  let total = measured.reduce((a, b) => a + b.h + (b.btnH || 0) + gap, 0);
  let y = PH - 40 - total;
  y = Math.max(y, 170);

  for (const b of measured) {
    if (b.kind === 'out') {
      ctx.fillStyle = '#2B5278';
      roundRect(ctx, PW - 24 - b.w, y, b.w, b.h, [22, 22, 6, 22]); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.font = `400 25px ${FONT_BODY}`; ctx.textBaseline = 'middle';
      ctx.fillText(b.text, PW - 24 - b.w + pad, y + b.h / 2);
    } else if (b.kind === 'typing') {
      ctx.fillStyle = '#1F2C38';
      roundRect(ctx, 24, y, b.w, b.h, [22, 22, 22, 6]); ctx.fill();
      for (let i = 0; i < 3; i++) {
        const k = Math.max(0, Math.sin(t * 7 - i * 0.9));
        ctx.fillStyle = `rgba(125,149,168,${0.45 + k * 0.55})`;
        ctx.beginPath(); ctx.arc(24 + 32 + i * 23, y + b.h / 2 - k * 5, 6, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const a = Math.min(1, b.since / 0.3);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(0, (1 - a) * 14);
      ctx.fillStyle = '#1F2C38';
      roundRect(ctx, 24, y, b.w, b.h, [22, 22, 22, 6]); ctx.fill();
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = '#FFFFFF'; ctx.font = `600 25px ${FONT_BODY}`;
      ctx.fillText(b.data.title, 24 + pad, y + 50);
      ctx.fillStyle = '#E3E9EE'; ctx.font = `400 25px ${FONT_BODY}`;
      b.lines.forEach((ln, i) => ctx.fillText(ln, 24 + pad, y + 50 + 40 + i * 34));
      let by = y + b.h + 6;
      for (const row of b.data.buttons) {
        const bw = (b.w - (row.length - 1) * 6) / row.length;
        row.forEach((label, i) => {
          const pressed = st.pressed === label;
          ctx.fillStyle = pressed ? C.lime : 'rgba(43,82,120,0.75)';
          roundRect(ctx, 24 + i * (bw + 6), by, bw, 56, 14); ctx.fill();
          ctx.fillStyle = pressed ? C.ink : '#FFFFFF';
          ctx.font = `500 22px ${FONT_BODY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(label, 24 + i * (bw + 6) + bw / 2, by + 29);
          ctx.textAlign = 'left';
        });
        by += 64;
      }
      ctx.restore();
    }
    y += b.h + (b.btnH || 0) + gap;
  }
}

// ---------- Плавности ----------
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOutBack = (x) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2; };
const easeOutCubic = (x) => 1 - (1 - x) ** 3;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

// ---------- Камера: «кадры» для разделов ----------
const SHOTS = {
  hero: { pos: [1.6, 3.4, 13.5], look: [0.5, 2.6, 0], off: 0.26 },
  site: { pos: [0.6, 2.4, 6.2], look: [-0.3, 2.05, 0], off: 0.2 },
  bot: { pos: [4.4, 2.8, 7.0], look: [2.75, 2.35, 0.6], off: 0.2 },
  app: { pos: [-0.6, 5.3, 3.6], look: [-1.9, 4.85, -2.4], off: 0.2 },
  process: { pos: [8.5, 8.0, 12.5], look: [0.3, 1.8, 0], off: 0.22 },
  about: { pos: [-7.5, 3.4, 10], look: [0.3, 2.3, 0], off: 0.22 },
  contact: { pos: [-1.5, 7.5, 12.5], look: [0.5, 2.2, 0], off: 0.24 },
};

async function init() {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    root.classList.add('no-webgl');
    return;
  }
  root.classList.add('has-webgl');
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  scene.background = new Color(C.studio);
  scene.fog = new Fog(C.studio, 16, 34);
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.65;

  const camera = new PerspectiveCamera(34, 1, 0.1, 100);

  scene.add(new HemisphereLight('#FFFFFF', '#B4B8D2', 0.9));
  const sun = new DirectionalLight('#FFFFFF', 2.1);
  sun.position.set(4, 9, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  sun.shadow.bias = -0.0005;
  sun.shadow.radius = 6;
  scene.add(sun);

  // Пол и подиум
  const floor = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ color: '#232A66', opacity: 0.14 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const podium = new Mesh(new CylinderGeometry(4.4, 4.5, 0.32, 96), clay('#ECEEF6', { clearcoat: 0.2, roughness: 0.7 }));
  podium.position.set(0.3, 0.16, 0.2);
  podium.receiveShadow = true;
  podium.castShadow = true;
  scene.add(podium);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (c) => { const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = maxAniso; return t; };

  // Шрифты должны загрузиться до рисования на canvas
  try {
    await Promise.all([
      document.fonts.load(`800 40px ${FONT_DISPLAY}`),
      document.fonts.load(`400 24px ${FONT_BODY}`),
      document.fonts.load(`600 24px ${FONT_BODY}`),
    ]);
  } catch (e) { /* рисуем системным шрифтом */ }

  const objects = [];
  const addObject = (group, { delay, bob = 0.08, speed = 1, hoverable = true }) => {
    group.traverse((m) => { if (m.isMesh) { m.castShadow = true; } });
    const o = {
      group, delay, bob, speed, hoverable, phase: Math.random() * Math.PI * 2,
      base: group.position.clone(), rot: group.rotation.clone(), hover: 0, spin: 0,
    };
    objects.push(o);
    scene.add(group);
    return o;
  };

  // --- Браузер: сайты ---
  const browser = new Group();
  const bodyDepth = 0.12, bev = 0.05;
  browser.add(new Mesh(slab(3.4, 2.32, bodyDepth, 0.18, bev), clay(C.paper)));
  const screens = { home: tex(browserCanvas('vash-sait.ru', drawMockSite)) };
  const screenMat = new MeshBasicMaterial({ map: screens.home, toneMapped: false });
  const bScreen = new Mesh(screenGeo(3.22, 2.12, 0.1), screenMat);
  bScreen.position.z = bodyDepth / 2 + bev + 0.003;
  browser.add(bScreen);
  browser.position.set(-0.3, 2.05, 0);
  browser.rotation.set(-0.03, 0.2, 0);
  const oBrowser = addObject(browser, { delay: 0.0, bob: 0.06, speed: 0.8 });

  // Скриншоты работ подгружаются в фоне
  const shots = {
    kofeinya: ['assets/img/kofeinya-19.webp', 'workstudio-takpol.github.io/kofeinya-19'],
    cyber: ['assets/img/cyber-dogg.webp', 'workstudio-takpol.github.io/cyber-dogg'],
    agni: ['assets/img/agnifood.webp', 'workstudio-takpol.github.io/agnifood'],
  };
  for (const [key, [src, url]] of Object.entries(shots)) {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => { screens[key] = tex(browserCanvas(url, drawCover(img))); };
    img.src = src;
  }

  // --- Телефон: бот ---
  const phone = new Group();
  phone.add(new Mesh(slab(1.22, 2.46, 0.1, 0.22, 0.05), clay(C.ink, { roughness: 0.3 })));
  const chatCanvas = document.createElement('canvas');
  chatCanvas.width = PW; chatCanvas.height = PH;
  const chatCtx = chatCanvas.getContext('2d');
  const chatTex = tex(chatCanvas);
  const pScreen = new Mesh(screenGeo(1.1, 2.3, 0.15), new MeshBasicMaterial({ map: chatTex, toneMapped: false }));
  pScreen.position.z = 0.1 / 2 + 0.05 + 0.003;
  phone.add(pScreen);
  phone.position.set(2.6, 1.85, 0.95);
  phone.rotation.set(0, -0.38, 0.05);
  const oPhone = addObject(phone, { delay: 0.15, bob: 0.07, speed: 1.1 });

  // --- Облачко сообщения ---
  const bubble = new Group();
  const bubbleMat = clay(C.cobalt, { roughness: 0.35 });
  bubble.add(new Mesh(slab(1.5, 1.0, 0.14, 0.46, 0.06), bubbleMat));
  const tail = new Shape();
  tail.moveTo(-0.5, -0.2); tail.lineTo(-0.12, -0.3); tail.lineTo(-0.62, -0.78); tail.closePath();
  const tailGeo = new ExtrudeGeometry(tail, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 4 });
  tailGeo.translate(0, 0, -0.07);
  bubble.add(new Mesh(tailGeo, bubbleMat));
  const dots = [0, 1, 2].map((i) => {
    const d = new Mesh(new SphereGeometry(0.095, 24, 16), clay('#FFFFFF'));
    d.position.set(-0.36 + i * 0.36, 0.02, 0.15);
    bubble.add(d);
    return d;
  });
  bubble.position.set(3.0, 3.5, 0.15);
  bubble.rotation.set(0, -0.32, 0.06);
  const oBubble = addObject(bubble, { delay: 0.3, bob: 0.1, speed: 1.3 });

  // --- Иконки приложений ---
  const apps = new Group();
  const tileGeo = slab(0.92, 0.92, 0.14, 0.26, 0.06);
  const mkTile = (color, glyph, x, y, z, rz) => {
    const g = new Group();
    g.add(new Mesh(tileGeo, clay(color)));
    glyph.position.z = 0.15;
    g.add(glyph);
    g.position.set(x, y, z);
    g.rotation.set(0.05, 0.35, rz);
    apps.add(g);
    return g;
  };
  const ring = new Mesh(new TorusGeometry(0.2, 0.06, 16, 48), clay(C.ink));
  const ball = new Mesh(new SphereGeometry(0.19, 32, 16), clay('#FFFFFF'));
  ball.scale.z = 0.5;
  const playGeo = new CylinderGeometry(0.22, 0.22, 0.08, 3);
  playGeo.rotateX(Math.PI / 2);
  playGeo.rotateZ(-Math.PI / 2);
  playGeo.translate(0.03, 0, 0);
  const play = new Mesh(playGeo, clay(C.cobalt));
  const tiles = [
    mkTile(C.lime, ring, 0, 0.62, 0, 0.12),
    mkTile(C.pink, ball, -0.5, -0.42, 0.35, -0.1),
    mkTile(C.paper, play, 0.62, -0.28, -0.3, 0.06),
  ];
  apps.position.set(-1.9, 4.9, -2.4);
  apps.scale.setScalar(0.9);
  const oApps = addObject(apps, { delay: 0.45, bob: 0.09, speed: 0.9 });

  // --- Курсор ---
  const cursorShape = new Shape();
  [[0, 0], [0, -1], [0.27, -0.73], [0.47, -1.14], [0.63, -1.07], [0.44, -0.67], [0.8, -0.67]].forEach(([x, y], i) =>
    (i ? cursorShape.lineTo(x, y) : cursorShape.moveTo(x, y)));
  cursorShape.closePath();
  const cursorGeo = new ExtrudeGeometry(cursorShape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 4 });
  const cursor = new Group();
  const cursorMesh = new Mesh(cursorGeo, clay(C.ink, { roughness: 0.25 }));
  cursorMesh.scale.setScalar(0.5);
  cursor.add(cursorMesh);
  cursor.position.set(-0.95, 1.38, 0.75);
  cursor.rotation.set(0, 0.2, 0.25);
  const oCursor = addObject(cursor, { delay: 0.6, bob: 0, speed: 1, hoverable: false });

  // ---------- Размеры и кадрирование ----------
  let W = 1, H = 1, wide = true;
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    wide = W / H > 1.05 && W > 900;
    renderer.setPixelRatio(Math.min(devicePixelRatio, W < 700 ? 1.5 : 1.75));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    applyOffset();
    // на узких экранах камера дальше, поэтому и туман отодвигается
    const fk = wide ? 1 : 1.9;
    scene.fog.near = 16 * fk; scene.fog.far = 34 * fk;
    needsRender = true;
  };

  // На широком экране сцена сдвинута вправо, слева остаётся место для текста;
  // на узком — немного вверх, над текстовыми карточками
  let offNow = 0.22, offTarget = 0.22;
  const applyOffset = () => {
    if (wide) camera.setViewOffset(W, H, -W * offNow, 0, W, H);
    else camera.setViewOffset(W, H, 0, H * 0.2, W, H);
    camera.updateProjectionMatrix();
  };

  const shotPos = new Vector3(), shotLook = new Vector3();
  const camPos = new Vector3(), camLook = new Vector3();
  const setShotVectors = (name) => {
    const s = SHOTS[name] || SHOTS.hero;
    shotLook.fromArray(s.look);
    shotPos.fromArray(s.pos);
    offTarget = s.off;
    // на узких экранах камера отъезжает, чтобы объект поместился по ширине
    const aspect = W / H;
    const k = wide ? 1 : Math.min(2.2, Math.max(1, 0.8 / aspect));
    shotPos.sub(shotLook).multiplyScalar(k).add(shotLook);
  };

  // ---------- Состояние ----------
  let currentShot = 'hero';
  let currentScreen = 'home';
  let flip = null;
  let needsRender = true;

  const applyScreen = (key) => {
    if (!screens[key] || key === currentScreen) return;
    if (reduceMotion) { screenMat.map = screens[key]; currentScreen = key; needsRender = true; return; }
    flip = { start: performance.now() / 1000, to: key, swapped: false };
    currentScreen = key;
  };

  const setShot = (name, screen) => {
    currentShot = name;
    setShotVectors(name);
    if (screen) applyScreen(screen);
    needsRender = true;
  };

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target;
      setShot(el.dataset.shot, el.dataset.screen || 'home');
    }
  }, { rootMargin: '-50% 0px -50% 0px', threshold: 0 });
  document.querySelectorAll('[data-shot]').forEach((el) => io.observe(el));

  // Наведение мыши: объекты поворачиваются к курсору
  const pointer = new Vector2(0, 0);
  const parallax = new Vector2(0, 0);
  let pointerActive = false;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    pointer.set((e.clientX / W) * 2 - 1, -(e.clientY / H) * 2 + 1);
    pointerActive = true;
    needsRender = true;
  }, { passive: true });
  document.addEventListener('mouseleave', () => { pointerActive = false; });
  const ray = new Raycaster();

  resize();
  setShotVectors('hero');
  // старт: камера чуть дальше и выше, затем подъезжает
  camLook.copy(shotLook);
  camPos.copy(shotPos).add(new Vector3(2.5, 2.2, 6));
  if (reduceMotion) camPos.copy(shotPos);
  addEventListener('resize', resize);

  const t0 = performance.now() / 1000;
  let last = t0;
  let lastChat = -1;

  const frame = (nowMs) => {
    const now = nowMs / 1000;
    const dt = Math.min(0.05, now - last);
    last = now;
    const t = reduceMotion ? 1000 : now - t0;

    const animating = !reduceMotion;
    if (!animating && !needsRender) { requestAnimationFrame(frame); return; }

    // Камера
    const kCam = reduceMotion ? 1 : 1 - Math.exp(-dt * 2.4);
    camPos.lerp(shotPos, kCam);
    camLook.lerp(shotLook, kCam);
    if (Math.abs(offTarget - offNow) > 0.0005) { offNow += (offTarget - offNow) * kCam; applyOffset(); }
    const kPar = 1 - Math.exp(-dt * 3);
    parallax.lerp(pointerActive && !reduceMotion ? pointer : new Vector2(0, 0), kPar);
    camera.position.set(camPos.x + parallax.x * 0.45, camPos.y + parallax.y * 0.25, camPos.z);
    camera.lookAt(camLook);

    // Наведение
    let hovered = null;
    if (pointerActive && !reduceMotion) {
      ray.setFromCamera(pointer, camera);
      const hit = ray.intersectObjects(objects.filter((o) => o.hoverable).map((o) => o.group), true)[0];
      if (hit) hovered = objects.find((o) => { let p = hit.object; while (p) { if (p === o.group) return true; p = p.parent; } return false; });
    }

    // Объекты
    for (const o of objects) {
      const p = reduceMotion ? 1 : clamp01((t - 0.25 - o.delay) / 1.2);
      const s = Math.max(0.0001, easeOutBack(p));
      o.hover += ((hovered === o ? 1 : 0) - o.hover) * (1 - Math.exp(-dt * 6));
      const bob = Math.sin(t * o.speed + o.phase) * o.bob;
      o.group.scale.setScalar(s * (1 + o.hover * 0.05));
      o.group.position.set(o.base.x, o.base.y + bob - (1 - easeOutCubic(p)) * 1.4 + o.hover * 0.12, o.base.z);
      o.group.rotation.set(
        o.rot.x + Math.sin(t * 0.6 + o.phase) * 0.03 - o.hover * pointer.y * 0.15,
        o.rot.y + Math.sin(t * 0.45 + o.phase) * 0.05 + o.hover * pointer.x * 0.35 + o.spin,
        o.rot.z,
      );
    }

    // Переворот браузера при смене скриншота
    if (flip) {
      const fp = clamp01((now - flip.start) / 0.95);
      oBrowser.spin = easeInOutCubic(fp) * Math.PI * 2;
      if (fp >= 0.5 && !flip.swapped) { screenMat.map = screens[flip.to]; flip.swapped = true; }
      if (fp >= 1) { flip = null; oBrowser.spin = 0; }
    }

    // Точки «печатает» в облачке
    dots.forEach((d, i) => { d.position.y = 0.02 + Math.max(0, Math.sin(t * 5 - i * 0.8)) * 0.09; });
    // Иконки приложений чуть покачиваются по отдельности
    tiles.forEach((g, i) => { g.rotation.y = 0.35 + Math.sin(t * 0.8 + i * 2) * 0.18; });
    // Курсор «кликает» по кнопке на экране сайта
    const click = (t % 3.2) / 3.2;
    const press = click > 0.82 && click < 0.92 ? Math.sin((click - 0.82) / 0.1 * Math.PI) : 0;
    cursor.position.z = oCursor.base.z - press * 0.12;
    cursor.position.x = oCursor.base.x + Math.sin(t * 0.9) * 0.08;
    cursor.position.y = oCursor.base.y + Math.cos(t * 1.1) * 0.06 + (1 - easeOutCubic(reduceMotion ? 1 : clamp01((t - 0.85) / 1.2))) * -1.4;

    // Диалог в телефоне (~20 кадров в секунду достаточно)
    const ct = reduceMotion ? 3.5 : (t % CYCLE);
    if (Math.abs(ct - lastChat) > 0.05 || lastChat < 0) {
      drawChat(chatCtx, ct);
      chatTex.needsUpdate = true;
      lastChat = ct;
    }

    renderer.render(scene, camera);
    needsRender = false;
    root.classList.add('scene-ready');
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

init();
