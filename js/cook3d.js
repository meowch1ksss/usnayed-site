(function () {
  'use strict';

  const section = document.getElementById('cooking');
  const canvas = document.getElementById('cookCanvas');
  if (!section || !canvas || !window.THREE) return;

  const T = window.THREE;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceMotion.matches;
  // На сенсорных устройствах (планшеты) снижаем нагрузку: меньше пикселей и теней
  const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;

  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    section.classList.add('cook3d--no-webgl');
    return;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.72;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(31, 1, 0.1, 60);
  camera.position.set(0, 5.2, 12.2);
  scene.fog = new T.Fog(0x0b0806, 16, 38);

  /* ---------- Утилиты ---------- */
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const remap = (v, a, b) => clamp01((v - a) / (b - a));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  };
  const smooth = (t) => t * t * (3 - 2 * t);

  function seeded(seed) {
    let s = seed >>> 0;
    return function () {
      s += 0x6D2B79F5;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomDisc(rng, radius) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * radius;
    return [Math.cos(a) * r, Math.sin(a) * r];
  }

  function lathe(points, segments) {
    return new T.LatheGeometry(points.map((p) => new T.Vector2(p[0], p[1])), segments || 160);
  }

  function canvasTex(w, h, draw, opts) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    if (!opts || opts.srgb !== false) tex.encoding = T.sRGBEncoding;
    tex.wrapS = tex.wrapT = opts && opts.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    if (opts && opts.repeat) tex.repeat.set(opts.repeat[0], opts.repeat[1]);
    return tex;
  }

  function speckles(ctx, w, h, count, rng, colors, minR, maxR) {
    for (let i = 0; i < count; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = minR + rng() * (maxR - minR);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
      ctx.fill();
    }
  }

  function roundedBox(w, h, d, r) {
    r = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
    const s = new T.Shape();
    const x = -w / 2;
    const y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    const g = new T.ExtrudeGeometry(s, {
      depth: d,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: Math.min(r * 0.55, d * 0.25),
      bevelThickness: Math.min(r * 0.55, d * 0.25),
      curveSegments: 6
    });
    g.translate(0, 0, -d / 2);
    g.center();
    return g;
  }

  function ribbonGeometry() {
    const len = 0.44;
    const wid = 0.13;
    const geo = new T.PlaneGeometry(len, wid, 14, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const u = x / len + 0.5;
      const v = y / wid + 0.5;
      const taper = 0.2 + 0.8 * Math.sin(Math.PI * clamp01(u));
      const curl = Math.sin(u * Math.PI * 1.7) * 0.105;
      const wave = Math.sin(v * Math.PI) * 0.028;
      pos.setXYZ(i, x, y * taper, curl + wave);
    }
    geo.computeVertexNormals();
    return geo;
  }

  /* ---------- Процедурные текстуры ---------- */
  const rngTex = seeded(101);

  const woodMap = canvasTex(1024, 1024, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#2b1a11');
    g.addColorStop(0.45, '#1d120c');
    g.addColorStop(1, '#120c08');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(7);
    for (let i = 0; i < 95; i++) {
      const y = rng() * h;
      const amp = 4 + rng() * 14;
      const freq = 0.006 + rng() * 0.012;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 12) {
        const yy = y + Math.sin(x * freq + i) * amp + Math.sin(x * freq * 2.7 + i * 2) * amp * 0.3;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = rng() > 0.45 ? 'rgba(255,215,170,.055)' : 'rgba(0,0,0,.24)';
      ctx.lineWidth = 0.8 + rng() * 1.8;
      ctx.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 20 + rng() * 45;
      const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
      rg.addColorStop(0, 'rgba(12,7,4,.85)');
      rg.addColorStop(0.55, 'rgba(45,27,16,.4)');
      rg.addColorStop(1, 'rgba(45,27,16,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.7, r * 0.7, rng() * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    speckles(ctx, w, h, 900, rng, ['rgba(0,0,0,.18)', 'rgba(255,220,180,.05)'], 0.4, 1.6);
  }, { repeat: [6, 6] });

  const matMap = canvasTex(1024, 1024, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, 520);
    g.addColorStop(0, '#4a2e1b');
    g.addColorStop(0.7, '#342114');
    g.addColorStop(1, '#24160d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    for (let r = 16; r < 520; r += 11) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = r % 22 === 0 ? 'rgba(255,214,160,.13)' : 'rgba(0,0,0,.26)';
      ctx.lineWidth = r % 22 === 0 ? 3.4 : 2.2;
      ctx.stroke();
    }
    const rng = seeded(19);
    for (let i = 0; i < 420; i++) {
      const a = rng() * Math.PI * 2;
      const r1 = 10 + rng() * 505;
      const seg = 3 + rng() * 4;
      ctx.beginPath();
      ctx.arc(0, 0, r1, a, a + 0.045 * seg);
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(255,226,185,.08)' : 'rgba(0,0,0,.24)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 42) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
      ctx.lineTo(Math.cos(a) * 512, Math.sin(a) * 512);
      ctx.strokeStyle = 'rgba(0,0,0,.13)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
    speckles(ctx, w, h, 1700, rng, ['rgba(255,225,180,.06)', 'rgba(0,0,0,.22)'], 0.5, 2.2);
  });

  const ceramicMap = canvasTex(1024, 1024, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w * 0.38, h * 0.34, 30, w * 0.5, h * 0.5, 700);
    g.addColorStop(0, '#f4e8d8');
    g.addColorStop(0.55, '#e6d6c0');
    g.addColorStop(1, '#cdb79e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(29);
    for (let r = 18; r < 700; r += 7) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      ctx.strokeStyle = r % 21 === 0 ? 'rgba(255,255,255,.16)' : 'rgba(120,90,60,.055)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    speckles(ctx, w, h, 5200, rng, ['rgba(80,50,28,.5)', 'rgba(120,84,48,.35)', 'rgba(255,250,240,.4)'], 0.5, 2.4);
    speckles(ctx, w, h, 70, rng, ['rgba(170,120,70,.15)'], 8, 24);
  });

  const clayMap = canvasTex(1024, 1024, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#b45d3a');
    g.addColorStop(0.45, '#9a4529');
    g.addColorStop(1, '#6f2e1c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(37);
    for (let i = 0; i < 90; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 18 + rng() * 80;
      const rg = ctx.createRadialGradient(x, y, 1, x, y, r);
      rg.addColorStop(0, rng() > 0.5 ? 'rgba(255,170,120,.14)' : 'rgba(40,15,8,.28)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let y = 0; y < h; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y + Math.sin(y * 0.05) * 1.2);
      ctx.lineTo(w, y + Math.cos(y * 0.04) * 1.2);
      ctx.strokeStyle = y % 20 === 0 ? 'rgba(255,210,170,.06)' : 'rgba(40,12,6,.1)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    speckles(ctx, w, h, 3200, rng, ['rgba(40,14,8,.35)', 'rgba(255,190,140,.25)', 'rgba(230,160,100,.2)'], 0.5, 2.1);
  });

  const soupMap = canvasTex(1024, 1024, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx * 0.9, cy * 0.86, 40, cx, cy, 520);
    g.addColorStop(0, '#c2411d');
    g.addColorStop(0.36, '#9a2a13');
    g.addColorStop(0.72, '#6e180c');
    g.addColorStop(1, '#460d06');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(43);
    for (let i = 0; i < 95; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 12 + rng() * 75;
      const rg = ctx.createRadialGradient(x, y, 2, x, y, r);
      rg.addColorStop(0, rng() > 0.45 ? 'rgba(255,140,55,.22)' : 'rgba(70,10,4,.32)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 90; i++) {
      const x = 80 + rng() * (w - 160);
      const y = 80 + rng() * (h - 160);
      const r = 1.5 + rng() * 4.5;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255,150,55,.55)' : 'rgba(255,190,90,.42)';
      ctx.fill();
    }
    for (let i = 0; i < 160; i++) {
      const x = rng() * w;
      const y = rng() * h;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * Math.PI);
      ctx.fillStyle = rng() > 0.3 ? 'rgba(72,104,30,.55)' : 'rgba(30,40,10,.5)';
      ctx.fillRect(0, 0, 2 + rng() * 6, 1 + rng() * 1.4);
      ctx.restore();
    }
  });

  const beefMap = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5a2c1a';
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(47);
    for (let i = 0; i < 70; i++) {
      const y = rng() * h;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const yy = y + Math.sin(x * 0.02 + i) * 18 + Math.sin(x * 0.07 + i * 3) * 5;
        if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(215,150,105,.4)' : 'rgba(35,12,6,.45)';
      ctx.lineWidth = 1 + rng() * 4;
      ctx.stroke();
    }
    speckles(ctx, w, h, 500, rng, ['rgba(30,10,5,.4)', 'rgba(230,170,120,.25)'], 0.5, 3);
  }, { repeat: [1, 1] });

  const potatoMap = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e9c277';
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(51);
    speckles(ctx, w, h, 800, rng, ['rgba(180,140,70,.35)', 'rgba(255,245,210,.5)', 'rgba(130,90,40,.25)'], 0.5, 2.5);
  });

  const carrotMap = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#df7c34';
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(57);
    for (let i = 0; i < 26; i++) {
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 4 + i * 5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,180,100,.22)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    speckles(ctx, w, h, 450, rng, ['rgba(130,60,15,.28)', 'rgba(255,210,150,.35)'], 0.5, 2);
  });

  const cabbageMap = canvasTex(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#dfe6ad');
    g.addColorStop(0.5, '#c3d085');
    g.addColorStop(1, '#eef2c8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,235,.42)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(0, h * (0.2 + i * 0.09));
      ctx.bezierCurveTo(w * 0.3, h * (0.1 + i * 0.09), w * 0.7, h * (0.4 + i * 0.09), w, h * (0.26 + i * 0.09));
      ctx.lineWidth = 2 + (i % 3) * 2;
      ctx.stroke();
    }
    speckles(ctx, 256, 256, 300, seeded(61), ['rgba(90,120,40,.22)', 'rgba(255,255,230,.35)'], 0.5, 2);
  });

  const creamMap = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fbf4e6';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createRadialGradient(w * 0.4, h * 0.35, 2, w * 0.5, h * 0.5, 180);
    g.addColorStop(0, 'rgba(255,255,255,.75)');
    g.addColorStop(0.7, 'rgba(240,228,208,.3)');
    g.addColorStop(1, 'rgba(210,190,160,.35)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    speckles(ctx, w, h, 90, seeded(67), ['rgba(190,170,140,.12)'], 0.6, 2);
  });

  const crumbMap = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7e5d40';
    ctx.fillRect(0, 0, w, h);
    const rng = seeded(71);
    for (let i = 0; i < 240; i++) {
      const x = rng() * w;
      const y = rng() * h;
      const r = 1 + rng() * 6;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.55 + rng() * 0.6), rng() * 3, 0, Math.PI * 2);
      ctx.fillStyle = rng() > 0.25 ? 'rgba(42,25,14,.55)' : 'rgba(225,190,145,.35)';
      ctx.fill();
    }
    speckles(ctx, w, h, 700, rng, ['rgba(240,210,170,.25)', 'rgba(40,22,12,.3)'], 0.5, 2.2);
  });

  const crustMap = canvasTex(512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4d2a16');
    g.addColorStop(0.5, '#6d3d20');
    g.addColorStop(1, '#3a1d0f');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    speckles(ctx, w, h, 1200, seeded(73), ['rgba(230,200,160,.2)', 'rgba(20,8,4,.35)'], 0.5, 2.4);
  });

  const clothMap = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3c3e2d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 4) {
      ctx.fillStyle = i % 8 === 0 ? 'rgba(220,210,180,.08)' : 'rgba(0,0,0,.10)';
      ctx.fillRect(i, 0, 1.4, h);
      ctx.fillRect(0, i, w, 1.4);
    }
    speckles(ctx, w, h, 800, seeded(79), ['rgba(220,210,180,.08)', 'rgba(0,0,0,.14)'], 0.5, 2);
  });

  /* Гербовая текстура укропа с прозрачностью */
  const dillMap = canvasTex(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const rng = seeded(83);
    ctx.lineCap = 'round';
    for (let s = 0; s < 4; s++) {
      const baseX = 110 + s * 12 + rng() * 8;
      const tipX = 48 + s * 55 + (rng() - 0.5) * 20;
      const tipY = 14 + rng() * 30;
      ctx.strokeStyle = s % 2 ? '#54822d' : '#3f6822';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(baseX, 246);
      ctx.quadraticCurveTo(baseX + (tipX - baseX) * 0.3, 130, tipX, tipY);
      ctx.stroke();
      for (let t = 0; t < 12; t++) {
        const u = 0.12 + t * 0.07;
        const px = baseX + (tipX - baseX) * u + Math.sin(u * 6 + s) * 8;
        const py = 246 + (tipY - 246) * u;
        for (let k = -1; k <= 1; k++) {
          const a = -Math.PI / 2 + k * 0.72 + (rng() - 0.5) * 0.35;
          const len = 16 + rng() * 18;
          ctx.strokeStyle = rng() > 0.4 ? '#5b8a33' : '#3d6420';
          ctx.lineWidth = 1.2 + rng() * 0.7;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.quadraticCurveTo(px + Math.cos(a) * len * 0.55 + 6, py + Math.sin(a) * len * 0.55, px + Math.cos(a) * len, py + Math.sin(a) * len);
          ctx.stroke();
        }
      }
    }
  }, { clamp: true, srgb: true });

  /* ---------- Окружение и свет ---------- */
  let envRT = null;

  function makeProceduralEnv() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#17100b');
    bg.addColorStop(0.5, '#2b1d14');
    bg.addColorStop(1, '#080605');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);
    function blob(x, y, rx, ry, color) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    blob(250, 140, 190, 110, 'rgba(255,238,210,.95)');
    blob(760, 170, 130, 90, 'rgba(255,153,88,.65)');
    blob(520, 60, 260, 70, 'rgba(255,220,180,.45)');
    blob(90, 330, 180, 100, 'rgba(255,190,120,.25)');
    const tex = new T.CanvasTexture(c);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.encoding = T.sRGBEncoding;
    return tex;
  }

  function applyEnvironment(tex) {
    const pmrem = new T.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const next = pmrem.fromEquirectangular(tex);
    scene.environment = next.texture;
    tex.dispose();
    if (envRT) envRT.dispose();
    envRT = next;
    pmrem.dispose();
  }

  // Мягкий студийный свет сразу, затем — HDRI Poly Haven (если сайт открыт по http/https)
  applyEnvironment(makeProceduralEnv());

  if (location.protocol !== 'file:' && T.RGBELoader) {
    new T.RGBELoader().load(
      'assets/hdri/studio_small_09_1k.hdr',
      (hdr) => {
        hdr.mapping = T.EquirectangularReflectionMapping;
        if (envRT) envRT.dispose();
        const pmrem = new T.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const next = pmrem.fromEquirectangular(hdr);
        scene.environment = next.texture;
        envRT = next;
        hdr.dispose();
        pmrem.dispose();
        if (reduce) renderOnce();
      },
      undefined,
      () => { /* остаёмся на процедурном окружении */ }
    );
  }

  scene.add(new T.HemisphereLight(0xfff0dd, 0x140d08, 0.16));

  const keyLight = new T.DirectionalLight(0xffe7cc, 0.85);
  keyLight.position.set(5.2, 9.5, 6.5);
  keyLight.castShadow = true;
  const shadowSize = isTouch ? 1024 : 2048;
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  keyLight.shadow.camera.left = -7;
  keyLight.shadow.camera.right = 7;
  keyLight.shadow.camera.top = 7;
  keyLight.shadow.camera.bottom = -7;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.radius = 4;
  scene.add(keyLight);

  const rimLight = new T.SpotLight(0xff7b3e, 15, 30, Math.PI / 5.5, 0.65, 1.5);
  rimLight.position.set(-7.5, 5.5, -5.5);
  rimLight.target.position.set(0, 0.9, 0);
  scene.add(rimLight, rimLight.target);

  const fillLight = new T.PointLight(0xffd5a5, 0.25, 24, 2);
  fillLight.position.set(6, 3, 7);
  scene.add(fillLight);

  const backLight = new T.PointLight(0xff8c4c, 0.2, 20, 2);
  backLight.position.set(2, 4.5, -7);
  scene.add(backLight);

  /* ---------- Материалы ---------- */
  const tableMat = new T.MeshStandardMaterial({ map: woodMap, color: 0x6f5a48, roughness: 0.62, metalness: 0, envMapIntensity: 0.2 });
  const matMat = new T.MeshStandardMaterial({ map: matMap, bumpMap: matMap, bumpScale: 0.025, color: 0x9c8671, roughness: 0.9, metalness: 0, envMapIntensity: 0.15 });
  const matRimMat = new T.MeshStandardMaterial({ color: 0x2f1d12, roughness: 0.86, metalness: 0 });

  const plateMat = new T.MeshPhysicalMaterial({
    map: ceramicMap,
    color: 0xffffff,
    roughness: 0.2,
    metalness: 0.02,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    reflectivity: 0.55,
    envMapIntensity: 1.15,
    side: T.DoubleSide,
    transparent: true
  });
  const plateRimMat = new T.MeshStandardMaterial({ color: 0xc79b53, metalness: 0.85, roughness: 0.28, envMapIntensity: 1.3, transparent: true });

  const bowlMat = new T.MeshPhysicalMaterial({
    map: clayMap,
    bumpMap: clayMap,
    bumpScale: 0.018,
    color: 0xffffff,
    roughness: 0.46,
    metalness: 0.02,
    clearcoat: 0.32,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.9,
    side: T.DoubleSide,
    transparent: true
  });
  const bowlRimMat = new T.MeshStandardMaterial({ color: 0xc9854d, metalness: 0.35, roughness: 0.42, transparent: true });

  const soupMat = new T.MeshPhysicalMaterial({
    map: soupMap,
    color: 0xffffff,
    roughness: 0.18,
    metalness: 0,
    clearcoat: 0.75,
    clearcoatRoughness: 0.06,
    reflectivity: 0.7,
    envMapIntensity: 0.9,
    emissive: 0x300a04,
    emissiveIntensity: 0.55,
    transparent: true
  });
  const soupEdgeMat = new T.MeshPhysicalMaterial({ color: 0x56140a, roughness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.1, transparent: true });
  const oilMat = new T.MeshPhysicalMaterial({ color: 0xe79a32, roughness: 0.06, clearcoat: 0.75, clearcoatRoughness: 0.04, emissive: 0x4c1c00, emissiveIntensity: 0.35, transparent: true, opacity: 0.8, depthWrite: false, envMapIntensity: 1.5 });

  const potatoMat = new T.MeshStandardMaterial({ map: potatoMap, roughness: 0.78, metalness: 0, envMapIntensity: 0.4 });
  const carrotMat = new T.MeshPhysicalMaterial({ map: carrotMap, roughness: 0.55, clearcoat: 0.22, clearcoatRoughness: 0.4, envMapIntensity: 0.7 });
  const cabbageMat = new T.MeshStandardMaterial({ map: cabbageMap, roughness: 0.55, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.6 });
  const beefMat = new T.MeshPhysicalMaterial({ map: beefMap, bumpMap: beefMap, bumpScale: 0.01, roughness: 0.48, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 0.85 });
  const creamMat = new T.MeshPhysicalMaterial({ map: creamMap, color: 0xffffff, roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.3, envMapIntensity: 1.0 });
  const dillMat = new T.MeshStandardMaterial({ map: dillMap, color: 0xffffff, roughness: 0.7, metalness: 0, side: T.DoubleSide, transparent: true, alphaTest: 0.16, depthWrite: false });
  const woodPropMat = new T.MeshStandardMaterial({ map: woodMap, color: 0xa97c52, roughness: 0.55, metalness: 0, envMapIntensity: 0.5 });
  const clothMat = new T.MeshStandardMaterial({ map: clothMap, color: 0xffffff, roughness: 0.95, metalness: 0, side: T.DoubleSide, envMapIntensity: 0.2 });

  /* ---------- Сцена: стол, подложка, тарелка, миска ---------- */
  const table = new T.Mesh(new T.CircleGeometry(40, 96), tableMat);
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.07;
  table.receiveShadow = true;
  scene.add(table);

  const matBase = new T.Mesh(new T.CylinderGeometry(2.98, 3.02, 0.075, 128), matMat);
  matBase.position.y = 0.002;
  matBase.receiveShadow = true;
  matBase.castShadow = true;
  scene.add(matBase);

  const matRim = new T.Mesh(new T.TorusGeometry(3.0, 0.07, 16, 160), matRimMat);
  matRim.rotation.x = Math.PI / 2;
  matRim.position.y = 0.045;
  matRim.castShadow = true;
  scene.add(matRim);

  const plate = new T.Mesh(
    lathe([
      [0, 0.04], [0.55, 0.04], [0.86, 0.05], [1.12, 0.065], [1.45, 0.085],
      [1.78, 0.15], [2.1, 0.27], [2.36, 0.42], [2.52, 0.56], [2.57, 0.66],
      [2.53, 0.72], [2.44, 0.7], [2.32, 0.57], [2.1, 0.4], [1.8, 0.27],
      [1.5, 0.2], [1.12, 0.16], [0.62, 0.15], [0, 0.15]
    ], 192),
    plateMat
  );
  plate.castShadow = true;
  plate.receiveShadow = true;

  const plateRim = new T.Mesh(new T.TorusGeometry(2.54, 0.028, 12, 160), plateRimMat);
  plateRim.rotation.x = Math.PI / 2;
  plateRim.position.y = 0.665;

  const plateGroup = new T.Group();
  plateGroup.add(plate, plateRim);
  plateGroup.position.y = 0.02;
  scene.add(plateGroup);

  const bowl = new T.Mesh(
    lathe([
      [0, 0.0], [0.55, 0.0], [0.78, 0.035], [0.95, 0.12], [1.12, 0.28],
      [1.28, 0.48], [1.44, 0.72], [1.58, 0.94], [1.68, 1.08], [1.73, 1.18],
      [1.7, 1.25], [1.62, 1.25], [1.56, 1.16], [1.44, 0.98], [1.3, 0.76],
      [1.14, 0.5], [0.98, 0.26], [0.82, 0.12], [0.55, 0.09], [0, 0.09]
    ], 192),
    bowlMat
  );
  bowl.castShadow = true;
  bowl.receiveShadow = true;

  const bowlRim = new T.Mesh(new T.TorusGeometry(1.675, 0.038, 14, 160), bowlRimMat);
  bowlRim.rotation.x = Math.PI / 2;
  bowlRim.position.y = 1.22;

  const bowlGroup = new T.Group();
  bowlGroup.add(bowl, bowlRim);
  bowlGroup.position.y = 0.16;
  scene.add(bowlGroup);

  /* ---------- Суп ---------- */
  const soupGeo = new T.RingGeometry(0.001, 1.43, 128, 26);
  soupGeo.rotateX(-Math.PI / 2);
  const soupBase = soupGeo.attributes.position.array.slice();
  const soup = new T.Mesh(soupGeo, soupMat);

  const soupEdge = new T.Mesh(new T.TorusGeometry(1.415, 0.026, 10, 128), soupEdgeMat);
  soupEdge.rotation.x = Math.PI / 2;
  soupEdge.position.y = 0.012;

  const soupGroup = new T.Group();
  soupGroup.add(soup, soupEdge);

  const oilGroup = new T.Group();
  const rngOil = seeded(89);
  for (let i = 0; i < 32; i++) {
    const [x, z] = randomDisc(rngOil, 1.28);
    const r = 0.013 + rngOil() * 0.032;
    const drop = new T.Mesh(new T.CircleGeometry(r, 18), oilMat);
    drop.rotation.x = -Math.PI / 2;
    drop.scale.set(1, 1, 0.55 + rngOil() * 0.5);
    drop.position.set(x, 0.006 + rngOil() * 0.002, z);
    oilGroup.add(drop);
  }
  soupGroup.add(oilGroup);
  soupGroup.position.y = 0.95;
  bowlGroup.add(soupGroup);

  /* ---------- Ингредиенты ---------- */
  const pieces = { veg: [], beef: [], cream: [], herbs: [] };

  function addPiece(cat, obj, opts) {
    obj.position.set(opts.x, opts.y, opts.z);
    obj.rotation.set(opts.rx || 0, opts.ry || 0, opts.rz || 0);
    obj.traverse((o) => {
      if (o.isMesh && !opts.noShadow) o.castShadow = true;
      if (o.isMesh) o.receiveShadow = true;
    });
    obj.userData = {
      home: new T.Vector3(opts.x, opts.y, opts.z),
      delay: opts.delay,
      dur: opts.dur,
      spin: opts.spin || 0,
      rot: obj.rotation.clone(),
      baseScale: opts.scale || 1
    };
    obj.scale.setScalar(0.0001);
    obj.visible = false;
    bowlGroup.add(obj);
    pieces[cat].push(obj);
  }

  const potatoGeo = roundedBox(0.22, 0.16, 0.2, 0.052);
  const carrotGeo = roundedBox(0.29, 0.085, 0.1, 0.03);
  const cabbageGeo = ribbonGeometry();
  const beefGeo = roundedBox(0.23, 0.17, 0.21, 0.045);

  const rngVeg = seeded(11);
  for (let i = 0; i < 11; i++) {
    const [x, z] = randomDisc(rngVeg, 1.08);
    addPiece('veg', new T.Mesh(potatoGeo, potatoMat), {
      x, y: 0.985 + rngVeg() * 0.015, z,
      ry: rngVeg() * Math.PI * 2,
      rz: (rngVeg() - 0.5) * 0.18,
      delay: rngVeg(), dur: 0.07, spin: 0.45,
      scale: 0.78 + rngVeg() * 0.42
    });
  }
  for (let i = 0; i < 9; i++) {
    const [x, z] = randomDisc(rngVeg, 1.1);
    addPiece('veg', new T.Mesh(carrotGeo, carrotMat), {
      x, y: 0.988 + rngVeg() * 0.012, z,
      rx: (rngVeg() - 0.5) * 0.35, ry: rngVeg() * Math.PI * 2, rz: (rngVeg() - 0.5) * 0.35,
      delay: rngVeg(), dur: 0.07, spin: 0.55,
      scale: 0.75 + rngVeg() * 0.4
    });
  }
  for (let i = 0; i < 10; i++) {
    const [x, z] = randomDisc(rngVeg, 1.08);
    addPiece('veg', new T.Mesh(cabbageGeo, cabbageMat), {
      x, y: 0.985 + rngVeg() * 0.012, z,
      rx: -Math.PI / 2 + (rngVeg() - 0.5) * 0.45,
      ry: rngVeg() * Math.PI * 2,
      rz: (rngVeg() - 0.5) * 0.4,
      delay: rngVeg(), dur: 0.07, spin: 0.4,
      scale: 0.8 + rngVeg() * 0.4
    });
  }

  const rngBeef = seeded(23);
  for (let i = 0; i < 9; i++) {
    const [x, z] = randomDisc(rngBeef, 0.9);
    addPiece('beef', new T.Mesh(beefGeo, beefMat), {
      x, y: 0.99 + rngBeef() * 0.012, z,
      rx: (rngBeef() - 0.5) * 0.6, ry: rngBeef() * Math.PI * 2, rz: (rngBeef() - 0.5) * 0.5,
      delay: rngBeef(), dur: 0.075, spin: 0.45,
      scale: 0.8 + rngBeef() * 0.4
    });
  }

  function makeCreamDollop() {
    const g = new T.Group();
    const base = new T.Mesh(new T.SphereGeometry(0.19, 24, 16), creamMat);
    base.scale.set(1, 0.36, 0.9);
    const mid = new T.Mesh(new T.SphereGeometry(0.125, 20, 14), creamMat);
    mid.scale.set(1, 0.58, 0.86);
    mid.position.set(0.025, 0.05, 0.01);
    const top = new T.Mesh(new T.SphereGeometry(0.06, 14, 10), creamMat);
    top.scale.set(0.78, 1.0, 0.78);
    top.position.set(0.05, 0.115, 0.015);
    g.add(base, mid, top);
    return g;
  }

  const rngCream = seeded(37);
  for (let i = 0; i < 4; i++) {
    const [x, z] = randomDisc(rngCream, 0.52);
    addPiece('cream', makeCreamDollop(), {
      x, y: 0.995 + rngCream() * 0.01, z,
      ry: rngCream() * Math.PI * 2,
      delay: rngCream(), dur: 0.07, spin: 0.25,
      scale: 0.78 + rngCream() * 0.35
    });
  }

  const dillGeoA = new T.PlaneGeometry(0.48, 0.48);
  dillGeoA.rotateX(-Math.PI / 2);
  const dillGeoB = dillGeoA.clone();
  dillGeoB.rotateY(Math.PI / 3);

  function makeDillSprig() {
    const g = new T.Group();
    g.add(new T.Mesh(dillGeoA, dillMat), new T.Mesh(dillGeoB, dillMat));
    return g;
  }

  const rngHerbs = seeded(53);
  for (let i = 0; i < 9; i++) {
    const [x, z] = randomDisc(rngHerbs, 0.98);
    addPiece('herbs', makeDillSprig(), {
      x, y: 0.995 + rngHerbs() * 0.004, z,
      ry: rngHerbs() * Math.PI * 2,
      delay: rngHerbs(), dur: 0.06, spin: 0.3,
      scale: 0.95 + rngHerbs() * 0.38,
      noShadow: true
    });
  }

  /* ---------- Декор: салфетка, хлеб, ложка ---------- */
  const clothGeo = new T.PlaneGeometry(2.6, 1.7, 18, 12);
  {
    const pos = clothGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(x * 2.1) * 0.025 + Math.cos(y * 3.4 + x) * 0.02);
    }
    clothGeo.computeVertexNormals();
  }
  const cloth = new T.Mesh(clothGeo, clothMat);
  cloth.rotation.set(-Math.PI / 2, 0, -0.35);
  cloth.position.set(3.25, -0.015, -0.35);
  cloth.receiveShadow = true;
  scene.add(cloth);

  const crumbMat = new T.MeshStandardMaterial({ map: crumbMap, roughness: 0.88, metalness: 0, envMapIntensity: 0.25 });
  const crustMapMat = new T.MeshStandardMaterial({ map: crustMap, roughness: 0.78, metalness: 0, envMapIntensity: 0.35 });

  function makeBreadSlice() {
    const s = new T.Shape();
    s.moveTo(-0.62, -0.4);
    s.quadraticCurveTo(-0.68, 0.05, -0.42, 0.34);
    s.quadraticCurveTo(-0.05, 0.62, 0.38, 0.38);
    s.quadraticCurveTo(0.66, 0.1, 0.62, -0.38);
    s.quadraticCurveTo(0.0, -0.5, -0.62, -0.4);
    const geo = new T.ExtrudeGeometry(s, {
      depth: 0.13,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: 0.035,
      bevelThickness: 0.03,
      curveSegments: 12
    });
    geo.center();
    return new T.Mesh(geo, [crumbMat, crustMapMat]);
  }
const bread = makeBreadSlice();
  bread.rotation.set(-Math.PI / 2, 0, 0.38);
  bread.position.set(3.3, 0.07, -0.35);
  bread.castShadow = true;
  bread.receiveShadow = true;
  scene.add(bread);


  /* ---------- Пар ---------- */
  function steamTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const ctx = c.getContext('2d');
    const rng = seeded(97);
    for (let i = 0; i < 11; i++) {
      const x = 50 + rng() * 156;
      const y = 50 + rng() * 156;
      const r = 26 + rng() * 62;
      const gr = ctx.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(255,246,232,.46)');
      gr.addColorStop(0.55, 'rgba(255,246,232,.15)');
      gr.addColorStop(1, 'rgba(255,246,232,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 256, 256);
    }
    const tex = new T.CanvasTexture(c);
    tex.encoding = T.sRGBEncoding;
    return tex;
  }

  const steamTex = steamTexture();
  const steam = [];
  const rngSteam = seeded(71);
  for (let i = 0; i < 13; i++) {
    const mat = new T.SpriteMaterial({
      map: steamTex,
      color: 0xfff3e5,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: T.NormalBlending
    });
    const s = new T.Sprite(mat);
    const [x, z] = randomDisc(rngSteam, 0.72);
    s.userData = {
      x, z,
      phase: rngSteam(),
      speed: 0.1 + rngSteam() * 0.08,
      size: 0.55 + rngSteam() * 0.65
    };
    s.position.set(x, 1.3, z);
    s.scale.set(1, 1.3, 1);
    s.renderOrder = 8;
    bowlGroup.add(s);
    steam.push(s);
  }

  const ranges = {
    veg: [0.335, 0.475],
    beef: [0.495, 0.63],
    cream: [0.665, 0.785],
    herbs: [0.72, 0.84]
  };

  function animatePieces(list, g, range, dropHeight) {
    const span = Math.max(0.01, range[1] - range[0]);
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      const d = m.userData;
      const start = range[0] + d.delay * Math.max(0, span - d.dur);
      const local = remap(g, start, start + d.dur);
      if (local <= 0) {
        m.visible = false;
        continue;
      }
      m.visible = true;
      const e = easeOutCubic(local);
      m.position.set(d.home.x, d.home.y + (1 - e) * dropHeight, d.home.z);
      const sc = easeOutBack(clamp01(local * 1.15));
      m.scale.setScalar(Math.max(0.0001, sc * d.baseScale));
      m.rotation.x = d.rot.x + (1 - local) * d.spin;
      m.rotation.z = d.rot.z + (1 - local) * d.spin * 0.7;
    }
  }

  let lastRipple = -1;

  function updateScene(g, time) {
    const plateP = easeOutCubic(remap(g, 0, 0.12));
    plateGroup.visible = plateP > 0.002;
    plateMat.opacity = plateP;
    plateRimMat.opacity = plateP;
    plateGroup.scale.setScalar(0.55 + 0.45 * plateP);
    plateGroup.position.y = 0.02 + (1 - plateP) * 1.3;
    plateGroup.rotation.y = (1 - plateP) * 1.5;

    const bowlP = easeOutCubic(remap(g, 0.15, 0.25));
    bowlGroup.visible = bowlP > 0.002;
    bowlGroup.position.y = 0.16 + (1 - bowlP) * 2.9;
    bowlGroup.rotation.z = (1 - bowlP) * 0.24;
    bowlGroup.rotation.y = (1 - bowlP) * 1.7;
    bowlGroup.scale.setScalar(0.78 + 0.22 * bowlP);
    bowlMat.opacity = bowlP;
    bowlRimMat.opacity = bowlP;

    const soupP = easeOutCubic(remap(g, 0.25, 0.33));
    soupGroup.visible = soupP > 0.002;
    soupGroup.position.y = 0.95 - (1 - soupP) * 0.6;
    soupGroup.scale.setScalar(0.02 + 0.98 * soupP);
    soupMat.opacity = soupP;
    soupEdgeMat.opacity = soupP;

    if (soupP > 0.01) {
      const pos = soupGeo.attributes.position;
      const arr = pos.array;
      for (let i = 0; i < pos.count; i++) {
        const ox = soupBase[i * 3];
        const oz = soupBase[i * 3 + 2];
        const r = Math.sqrt(ox * ox + oz * oz);
        const a = Math.atan2(oz, ox);
        arr[i * 3 + 1] = Math.sin(time * 1.15 + r * 5.2 + a * 2) * 0.0045 * soupP
          + Math.sin(time * 0.8 - r * 8.5) * 0.0025 * soupP;
      }
      pos.needsUpdate = true;
      if (time - lastRipple > 0.05) {
        soupGeo.computeVertexNormals();
        lastRipple = time;
      }
    }

    animatePieces(pieces.veg, g, ranges.veg, 3.4);
    animatePieces(pieces.beef, g, ranges.beef, 3.1);
    animatePieces(pieces.cream, g, ranges.cream, 3.2);
    animatePieces(pieces.herbs, g, ranges.herbs, 2.8);

    const steamP = remap(g, 0.84, 1);
    for (let i = 0; i < steam.length; i++) {
      const s = steam[i];
      const d = s.userData;
      if (steamP <= 0) {
        s.material.opacity = 0;
        continue;
      }
      const frac = ((time * d.speed + d.phase) % 1 + 1) % 1;
      s.position.set(
        d.x + Math.sin(time * 0.7 + d.phase * 6) * 0.14,
        1.28 + frac * 2.3,
        d.z
      );
      s.material.opacity = Math.sin(Math.PI * frac) * 0.56 * smooth(steamP);
      const sc = d.size * (0.65 + frac * 0.85);
      s.scale.set(sc, sc * 1.4, 1);
    }

    const angle = (g - 0.5) * 0.5;
    const radius = 12.6 - g * 1.0;
    camera.position.set(Math.sin(angle) * radius, 6.4 - g * 0.5, Math.cos(angle) * radius);
    camera.lookAt(0, 0.84, 0);
  }

  const stepEls = Array.from(section.querySelectorAll('.cook3d__step'));
  let active = -1;
  let target = 0;
  let current = 0;
  let raf = 0;
  let visible = true;

  function readScroll() {
    if (!stepEls.length) return 0;
    const anchor = window.innerHeight * (window.innerWidth <= 760 ? 0.72 : 0.5);
    let idx = 0;
    for (let i = 0; i < stepEls.length; i++) {
      const top = stepEls[i].getBoundingClientRect().top;
      if (top <= anchor) idx = i;
    }
    const rect = stepEls[idx].getBoundingClientRect();
    const local = clamp01((anchor - rect.top) / Math.max(1, rect.height));
    target = clamp01((idx + local) / stepEls.length);
    if (idx !== active) {
      active = idx;
      for (let i = 0; i < stepEls.length; i++) {
        stepEls[i].classList.toggle('is-active', i === idx);
      }
    }
    return target;
  }

  function renderOnce() {
    updateScene(1, 0);
    renderer.render(scene, camera);
  }

  function frame(now) {
    if (!visible || reduce) {
      raf = 0;
      return;
    }
    readScroll();
    current += (target - current) * 0.115;
    if (Math.abs(target - current) < 0.0005) current = target;
    updateScene(current, now / 1000);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (raf || reduce || !visible) return;
    readScroll();
    raf = requestAnimationFrame(frame);
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isTouch ? 1.4 : 1.8));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduce) renderOnce();
  }

  new ResizeObserver(resize).observe(canvas);

  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) {
        if (reduce) renderOnce();
        else startLoop();
      }
    }, { rootMargin: '200px' }).observe(section);
  }

  window.addEventListener('scroll', function () {
    readScroll();
    if (reduce) renderOnce();
  }, { passive: true });

  window.addEventListener('resize', function () {
    readScroll();
  });

  reduceMotion.addEventListener('change', function (event) {
    reduce = event.matches;
    if (reduce) {
      current = 1;
      target = 1;
      renderOnce();
    } else {
      startLoop();
    }
  });

  resize();
  readScroll();
  updateScene(reduce ? 1 : 0, 0);
  renderer.render(scene, camera);
  if (!reduce) startLoop();
})();
