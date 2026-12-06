/* Arı Kolonisi: çayır çizimi (canvas 2D).
 * Scene: bir çayır görünümü (veri → çiçekler, merkezler → kovanlar, food source'lar → taslak kovanlar, arılar).
 * Meadow: tüm pencereyi kaplayan canvas, arka plan, ortam efektleri ve konfeti.
 */
(function (root) {
  'use strict';
  var TAU = Math.PI * 2;
  var PALETTE = ['#FF4F8B', '#8F5BFF', '#1C9BFF', '#FF9A1F', '#E8384F', '#00BFC9'];
  var PAL_RGB = PALETTE.map(hexToRgb);
  var REDUCED = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function hexToRgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function shade(hex, amt) {
    var c = hexToRgb(hex), t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return 'rgb(' + c.map(function (v) { return Math.round(v + (t - v) * p); }).join(',') + ')';
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(a, b, rate, dt) { return lerp(a, b, 1 - Math.exp(-rate * dt)); }
  function easeOutBack(t) { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
  function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function makeCanvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; }
  function roundRect(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function hexPath(g, x, y, r, rot) {
    rot = rot || 0;
    g.moveTo(x + r * Math.cos(rot), y + r * Math.sin(rot));
    for (var i = 1; i < 6; i++) g.lineTo(x + r * Math.cos(rot + i * TAU / 6), y + r * Math.sin(rot + i * TAU / 6));
    g.closePath();
  }

  /* ------------------------------------------------------------------ sprite'lar */
  var SPR = { flowers: {}, glow: null, dpr: 1 };

  // Çiçek sprite'ı: px (cihaz pikseli) çapında, rot açısında; gölge döndürülmez.
  function flowerSprite(color, shape, px, rot) {
    var S = Math.ceil(px * 1.12) + 4, c = makeCanvas(S, S), g = c.getContext('2d'), r = px / 2;
    g.translate(S / 2, S / 2);
    var petals = shape === 'iris' ? 3 : 5, i;
    g.fillStyle = 'rgba(25,60,10,0.22)';
    g.beginPath(); g.ellipse(r * 0.07, r * 0.1, r * 0.8, r * 0.72, 0, 0, TAU); g.fill();
    g.rotate(rot);
    for (i = 0; i < petals; i++) {
      g.save(); g.rotate(i / petals * TAU - Math.PI / 2);
      var grd = g.createLinearGradient(0, 0, r * 0.95, 0);
      grd.addColorStop(0, shade(color, 0.45)); grd.addColorStop(0.55, color); grd.addColorStop(1, shade(color, -0.08));
      g.fillStyle = grd;
      g.beginPath();
      if (shape === 'iris') g.ellipse(r * 0.47, 0, r * 0.47, r * 0.36, 0, 0, TAU);
      else g.ellipse(r * 0.47, 0, r * 0.44, r * 0.25, 0, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = px / 46; g.stroke();
      g.restore();
    }
    if (shape === 'iris') {
      for (i = 0; i < 3; i++) {
        g.save(); g.rotate(i / 3 * TAU + Math.PI / 6 - Math.PI / 2);
        g.fillStyle = shade(color, -0.28);
        g.beginPath(); g.ellipse(r * 0.3, 0, r * 0.3, r * 0.15, 0, 0, TAU); g.fill();
        g.restore();
      }
    }
    var cg = g.createRadialGradient(-r * 0.06, -r * 0.06, 0, 0, 0, r * 0.25);
    cg.addColorStop(0, '#FFF6C2'); cg.addColorStop(0.55, '#FFC93C'); cg.addColorStop(1, '#D88C00');
    g.fillStyle = cg; g.beginPath(); g.arc(0, 0, r * 0.23, 0, TAU); g.fill();
    return c;
  }

  // Dönüşleri önceden çizilmiş kareler: her karede yalnızca hizalı bir kopyalama yapılır (CPU'da da hızlı).
  var FRAMES = 12;
  function getFlowerFrames(colorIdx, shape, px) {
    px = Math.max(6, Math.round(px));
    var key = shape + ':' + colorIdx + ':' + px, fr = SPR.flowers[key];
    if (fr) return fr;
    var period = TAU / (shape === 'iris' ? 3 : 5), col = colorIdx < 0 ? '#FFF7E0' : PALETTE[colorIdx % PALETTE.length];
    fr = [];
    for (var k = 0; k < FRAMES; k++) fr.push(flowerSprite(col, shape, px, k / FRAMES * period));
    SPR.flowers[key] = fr;
    return fr;
  }

  function glowSprite() {
    var px = Math.round(32 * SPR.dpr), c = makeCanvas(px, px), g = c.getContext('2d'), r = px / 2;
    var gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,250,210,1)'); gr.addColorStop(0.18, 'rgba(255,214,90,0.95)');
    gr.addColorStop(0.45, 'rgba(255,170,0,0.35)'); gr.addColorStop(1, 'rgba(255,150,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, px, px);
    return c;
  }

  /* ------------------------------------------------------------------ arka plan */
  function makeBackground(W, H, dpr) {
    var c = makeCanvas(Math.ceil(W * dpr), Math.ceil(H * dpr)), g = c.getContext('2d'), i;
    g.scale(dpr, dpr);
    var lg = g.createLinearGradient(0, 0, W * 0.6, H);
    lg.addColorStop(0, '#B9E37C'); lg.addColorStop(0.45, '#8FCB5C'); lg.addColorStop(1, '#5EA440');
    g.fillStyle = lg; g.fillRect(0, 0, W, H);
    var seed = 1;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    for (i = 0; i < 34; i++) { // yumuşak lekeler
      var x = rnd() * W, y = rnd() * H, r = 80 + rnd() * 260, light = rnd() < 0.5;
      var rg = g.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, light ? 'rgba(214,240,140,0.20)' : 'rgba(50,110,30,0.16)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    var cols = ['#4B9634', '#64AE45', '#8ACB5C', '#3C852B', '#A9DB74', '#7BBF50'];
    var count = Math.min(26000, Math.round(W * H / 95));
    g.lineCap = 'round';
    for (i = 0; i < count; i++) { // çim
      var gx = rnd() * W, gy = rnd() * H, len = 4 + rnd() * 9, bend = (rnd() - 0.5) * 6;
      g.strokeStyle = cols[(rnd() * cols.length) | 0];
      g.globalAlpha = 0.25 + rnd() * 0.4;
      g.lineWidth = 0.8 + rnd() * 1.1;
      g.beginPath(); g.moveTo(gx, gy); g.quadraticCurveTo(gx + bend * 0.4, gy - len * 0.6, gx + bend, gy - len); g.stroke();
    }
    g.globalAlpha = 1;
    for (i = 0; i < 90; i++) { // yonca kümeleri (veri olmayan süs: yeşil, çiçeksiz)
      var cx = rnd() * W, cy = rnd() * H, s = 2.2 + rnd() * 2.2;
      g.fillStyle = 'rgba(70,140,45,0.35)';
      for (var l = 0; l < 3; l++) { g.beginPath(); g.arc(cx + Math.cos(l * 2.1) * s, cy + Math.sin(l * 2.1) * s, s, 0, TAU); g.fill(); }
    }
    var sun = g.createRadialGradient(W * 0.12, -H * 0.05, 0, W * 0.12, -H * 0.05, Math.max(W, H) * 0.95);
    sun.addColorStop(0, 'rgba(255,236,160,0.42)'); sun.addColorStop(0.5, 'rgba(255,236,160,0.10)'); sun.addColorStop(1, 'rgba(255,236,160,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
    var vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(18,52,8,0.38)');
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    return c;
  }

  /* ------------------------------------------------------------------ arı */
  function Bee(role, idx, x, y) {
    this.role = role; this.idx = idx;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.ang = Math.random() * TAU;
    this.ph = Math.random() * TAU;
    this.orbitR = 9 + Math.random() * 12;
    this.orbitW = (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 2.2);
    this.anchor = { kind: 'home' };
    this.busy = 0; this.scout = 0; this.idle = 0; this.trail = []; this.alpha = 0; this.speed = 300;
  }

  Bee.prototype.target = function (sc) {
    var a = this.anchor;
    if (a.kind === 'plan') {
      var p = sc.plans[a.i];
      if (p && p.c) return [sc.sx(p.c[2 * a.c]), sc.sy(p.c[2 * a.c + 1])];
    } else if (a.kind === 'world') return [sc.sx(a.x), sc.sy(a.y)];
    return [sc.home.x, sc.home.y - 6];
  };

  Bee.prototype.update = function (dt, t, sc) {
    var tg = this.target(sc), tx = tg[0], ty = tg[1];
    var orbit = this.busy > 0 ? 2 : this.orbitR, oa = t * this.orbitW + this.ph;
    tx += Math.cos(oa) * orbit; ty += Math.sin(oa) * orbit * 0.75;
    var dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy) || 1;
    var maxV = this.speed * (this.busy > 0 ? 1.7 : 1) * (this.scout > 0 ? 1.3 : 1);
    var want = Math.min(maxV, d * 7);
    var dvx = dx / d * want - this.vx, dvy = dy / d * want - this.vy, acc = 2600 * dt, dl = Math.hypot(dvx, dvy);
    if (dl > acc) { dvx *= acc / dl; dvy *= acc / dl; }
    this.vx += dvx; this.vy += dvy;
    var wob = this.scout > 0 ? 900 : 160;
    this.vx += Math.sin(t * 9.1 + this.ph * 3) * wob * dt;
    this.vy += Math.cos(t * 7.7 + this.ph * 5) * wob * dt;
    this.x += this.vx * dt; this.y += this.vy * dt;
    var sp = Math.hypot(this.vx, this.vy);
    if (sp > 8) {
      var ta = Math.atan2(this.vy, this.vx), da = ta - this.ang;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      this.ang += da * Math.min(1, dt * 12);
    }
    this.busy = Math.max(0, this.busy - dt);
    this.alpha = Math.min(1, this.alpha + dt * 2.5);
    if (this.scout > 0) {
      this.scout -= dt;
      this.trail.push(this.x, this.y);
      if (this.trail.length > 70) this.trail.splice(0, 2);
    } else if (this.trail.length) this.trail.splice(0, 4);
    this.idle += dt;
  };

  Bee.prototype.go = function (anchor, busy) { this.anchor = anchor; this.busy = busy || 0.5; this.idle = 0; };

  // Arı gövdesi: 24 yön × 3 kanat karesi önceden çizilir; her karede yalnızca kopyalanır.
  function paintBee(g, s, flap) {
    g.fillStyle = 'rgba(235,248,255,0.8)'; g.strokeStyle = 'rgba(120,150,170,0.65)'; g.lineWidth = 0.7 * s;
    g.beginPath(); g.ellipse(-1 * s, -4.8 * s * flap, 4.6 * s, 3 * s * flap + 0.4, -0.35, 0, TAU); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(-1 * s, 4.8 * s * flap, 4.6 * s, 3 * s * flap + 0.4, 0.35, 0, TAU); g.fill(); g.stroke();
    var bg = g.createLinearGradient(0, -5 * s, 0, 5 * s);
    bg.addColorStop(0, '#FFE680'); bg.addColorStop(0.5, '#FFC21A'); bg.addColorStop(1, '#E39A00');
    g.fillStyle = bg;
    g.beginPath(); g.ellipse(0, 0, 7.4 * s, 5 * s, 0, 0, TAU); g.fill();
    g.save(); g.beginPath(); g.ellipse(0, 0, 7.4 * s, 5 * s, 0, 0, TAU); g.clip();
    g.fillStyle = '#2E1E0C';
    g.fillRect(-4.2 * s, -6 * s, 2.1 * s, 12 * s); g.fillRect(-0.4 * s, -6 * s, 2.1 * s, 12 * s);
    g.restore();
    g.fillStyle = '#2E1E0C';
    g.beginPath(); g.moveTo(-7.2 * s, -1.3 * s); g.lineTo(-10 * s, 0); g.lineTo(-7.2 * s, 1.3 * s); g.fill();
    g.beginPath(); g.arc(6.6 * s, 0, 3.6 * s, 0, TAU); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(7.8 * s, -1.2 * s, 1.1 * s, 0, TAU); g.fill();
    g.strokeStyle = '#2E1E0C'; g.lineWidth = 0.9 * s;
    g.beginPath(); g.moveTo(8.5 * s, -2 * s); g.quadraticCurveTo(11 * s, -4 * s, 12 * s, -3 * s); g.stroke();
    g.beginPath(); g.moveTo(8.5 * s, 2 * s); g.quadraticCurveTo(11 * s, 4 * s, 12 * s, 3 * s); g.stroke();
  }

  var BEE_DIRS = 24, FLAPS = [1, 0.62, 0.3];
  function beeFrames(s) {
    var key = Math.round(s * SPR.dpr * 20), fr = SPR.bees && SPR.bees[key];
    if (fr) return fr;
    SPR.bees = SPR.bees || {};
    var sd = s * SPR.dpr, S = Math.ceil(30 * sd) + 2;
    fr = [];
    for (var f = 0; f < FLAPS.length; f++) {
      for (var a = 0; a < BEE_DIRS; a++) {
        var c = makeCanvas(S, S), g = c.getContext('2d');
        g.translate(S / 2, S / 2); g.rotate(a / BEE_DIRS * TAU);
        paintBee(g, sd, FLAPS[f]);
        fr.push(c);
      }
    }
    SPR.bees[key] = fr;
    return fr;
  }

  function drawBee(g, b, t, s) {
    var x = b.x, y = b.y, i, dpr = SPR.dpr;
    g.globalAlpha = b.alpha;
    if (b.trail.length > 4) {
      g.strokeStyle = 'rgba(255,110,60,0.55)'; g.lineWidth = 2.2 * s; g.setLineDash([2 * s, 5 * s]);
      g.beginPath(); g.moveTo(b.trail[0], b.trail[1]);
      for (i = 2; i < b.trail.length; i += 2) g.lineTo(b.trail[i], b.trail[i + 1]);
      g.stroke(); g.setLineDash([]);
    }
    var hover = 9 * s + Math.sin(t * 6 + b.ph) * 2 * s;
    g.fillStyle = 'rgba(20,50,10,0.22)';
    g.beginPath(); g.ellipse(x + 2 * s, y + hover, 6 * s, 2.4 * s, 0, 0, TAU); g.fill();
    if (b.scout > 0) {
      var rs = 20 * s;
      g.drawImage(SPR.red, x - rs, y - rs, rs * 2, rs * 2);
    } else if (b.role === 'onlooker') {
      g.strokeStyle = 'rgba(80,170,255,0.75)'; g.lineWidth = 1.6 * s;
      g.beginPath(); g.arc(x, y, 9.5 * s, 0, TAU); g.stroke();
    }
    var fr = beeFrames(s), ang = ((b.ang % TAU) + TAU) % TAU;
    var ai = Math.round(ang / TAU * BEE_DIRS) % BEE_DIRS, ph = Math.floor(t * 34 + b.ph * 3) % 4;
    var spr = fr[[0, 1, 2, 1][ph] * BEE_DIRS + ai], S = spr.width;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(spr, Math.round(x * dpr - S / 2), Math.round(y * dpr - S / 2));
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
  }

  function redGlowSprite() {
    var px = Math.round(32 * SPR.dpr), c = makeCanvas(px, px), g = c.getContext('2d'), r = px / 2;
    var gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, 'rgba(255,90,40,0.6)'); gr.addColorStop(1, 'rgba(255,90,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, px, px);
    return c;
  }

  /* ------------------------------------------------------------------ kovan */
  function drawSkep(g, x, y, R, style, colorIdx, o) {
    o = o || {};
    var lift = o.lift || 0, sc = o.scale || 1, alpha = o.alpha === undefined ? 1 : o.alpha;
    R *= sc;
    g.globalAlpha = alpha;
    g.fillStyle = 'rgba(20,45,8,' + (0.28 - lift * 0.012) + ')';
    g.beginPath(); g.ellipse(x + R * 0.12 + lift * 0.4, y + R * 0.62 + lift * 0.6, R * (1.05 + lift * 0.02), R * 0.34, 0, 0, TAU); g.fill();
    y -= lift;
    var col = colorIdx >= 0 ? PALETTE[colorIdx % PALETTE.length] : '#FFFFFF';
    g.fillStyle = col;
    g.beginPath(); g.ellipse(x, y + R * 0.55, R * 1.08, R * 0.38, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = Math.max(1.5, R * 0.08); g.stroke();
    var y0 = y + R * 0.5, y1 = y - R * 0.98, w = R * 0.92;
    var body = g.createLinearGradient(x - w, 0, x + w, 0);
    if (style === 'robot') { body.addColorStop(0, '#EEF3F8'); body.addColorStop(0.5, '#B4C2D3'); body.addColorStop(1, '#6E8299'); }
    else { body.addColorStop(0, '#FFE08A'); body.addColorStop(0.5, '#F4B73F'); body.addColorStop(1, '#C47F12'); }
    g.fillStyle = body;
    g.beginPath(); g.moveTo(x - w, y0);
    g.bezierCurveTo(x - w * 1.08, y - R * 0.25, x - w * 0.72, y1, x, y1);
    g.bezierCurveTo(x + w * 0.72, y1, x + w * 1.08, y - R * 0.25, x + w, y0);
    g.closePath(); g.fill();
    g.strokeStyle = style === 'robot' ? 'rgba(60,75,95,0.55)' : 'rgba(125,70,0,0.5)';
    g.lineWidth = Math.max(1, R * 0.075);
    for (var b = 1; b <= 4; b++) {
      var yy = y0 - (y0 - y1) * b / 5.2, f = Math.sqrt(1 - Math.pow((y0 - yy) / (y0 - y1), 2.2)) * w * 0.98;
      g.beginPath(); g.moveTo(x - f, yy); g.quadraticCurveTo(x, yy + R * 0.12, x + f, yy); g.stroke();
    }
    g.fillStyle = style === 'robot' ? '#2C3A4C' : '#5A3200';
    g.beginPath(); g.ellipse(x, y0 - R * 0.14, R * 0.26, R * 0.22, 0, Math.PI, TAU); g.fill();
    g.fillRect(x - R * 0.26, y0 - R * 0.15, R * 0.52, R * 0.12);
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.ellipse(x - w * 0.45, y - R * 0.45, R * 0.13, R * 0.32, 0.5, 0, TAU); g.fill();
    if (style === 'robot') {
      g.strokeStyle = '#4A5B70'; g.lineWidth = Math.max(1.2, R * 0.07);
      g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y1 - R * 0.42); g.stroke();
      g.fillStyle = '#FF5A5A'; g.beginPath(); g.arc(x, y1 - R * 0.47, R * 0.13, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ sahne */
  function Scene(opt) {
    opt = opt || {};
    this.style = opt.style || 'bee';
    this.shape = opt.shape || 'daisy';
    this.rect = { x: 0, y: 0, w: 10, h: 10 }; this.rectT = null;
    this.world = null; this.bounds = null; this.pad = 0.06;
    this.map = { s: 1, cx: 0, cy: 0, wcx: 0, wcy: 0 };
    this.P = null; this.K = 0; this.n = 0;
    this.hives = []; this.hiveRate = 9; this.hiveAlpha = 1;
    this.ghost = null;
    this.plans = []; this.plansOn = true; this.focus = -1; this.planAlpha = 0.85;
    this.bees = []; this.employed = []; this.onlookers = [];
    this.pollen = []; this.pollenOn = true; this.linesOn = true; this.terrOn = true;
    this.terrAlpha = 0;
    this.fx = [];
    this.home = { x: 0, y: 0, on: false };
    this.framed = false;
    this.terr = makeCanvas(2, 2); this.tctx = this.terr.getContext('2d'); this.timg = null; this.tkey = '';
    this.lab = null; this.flash = 0;
  }

  Scene.prototype.setRect = function (r, now) {
    this.rectT = { x: r.x, y: r.y, w: r.w, h: r.h };
    if (now || this.rect.w < 20) this.rect = { x: r.x, y: r.y, w: r.w, h: r.h };
    this.updateMap();
  };

  Scene.prototype.updateMap = function () {
    var r = this.rect, b = this.world || this.bounds;
    if (!b) return;
    var padX = r.w * this.pad + 22, padY = r.h * this.pad + 22;
    var iw = Math.max(10, r.w - 2 * padX), ih = Math.max(10, r.h - 2 * padY);
    var bw = Math.max(1e-6, b.xmax - b.xmin), bh = Math.max(1e-6, b.ymax - b.ymin);
    var m = this.map;
    m.s = Math.min(iw / bw, ih / bh);
    m.cx = r.x + r.w / 2; m.cy = r.y + r.h / 2;
    m.wcx = (b.xmin + b.xmax) / 2; m.wcy = (b.ymin + b.ymax) / 2;
    this.home.x = r.x + 40; this.home.y = r.y + r.h - 36;
  };

  Scene.prototype.sx = function (wx) { return this.map.cx + (wx - this.map.wcx) * this.map.s; };
  Scene.prototype.sy = function (wy) { return this.map.cy - (wy - this.map.wcy) * this.map.s; };
  Scene.prototype.wx = function (sx) { return this.map.wcx + (sx - this.map.cx) / this.map.s; };
  Scene.prototype.wy = function (sy) { return this.map.wcy - (sy - this.map.cy) / this.map.s; };
  Scene.prototype.contains = function (x, y) { var r = this.rect; return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; };

  // P: {x, y, n}; extra: haritaya dahil edilecek ek noktalar [x, y, ...]
  Scene.prototype.setData = function (P, K, extra, t) {
    this.P = P; this.K = K; this.n = P ? P.n : 0;
    var n = this.n, i;
    if (!this.world && P) {
      var b = Engine.bounds(P);
      if (extra) for (i = 0; i < extra.length; i += 2) {
        b.xmin = Math.min(b.xmin, extra[i]); b.xmax = Math.max(b.xmax, extra[i]);
        b.ymin = Math.min(b.ymin, extra[i + 1]); b.ymax = Math.max(b.ymax, extra[i + 1]);
      }
      this.bounds = b;
    }
    this.updateMap();
    this.jx = new Float32Array(n); this.jy = new Float32Array(n);
    this.ph = new Float32Array(n); this.pop = new Float32Array(n); this.bd = new Float32Array(n);
    this.lab = new Int32Array(n).fill(-1);
    var seen = {};
    for (i = 0; i < n; i++) {
      var key = P.x[i] + ',' + P.y[i], m = seen[key] = (seen[key] || 0) + 1;
      if (m > 1) { var a = m * 2.39996, rr = 3.4 * Math.sqrt(m - 1); this.jx[i] = Math.cos(a) * rr; this.jy[i] = Math.sin(a) * rr; }
      this.ph[i] = hash(i) * TAU;
      this.bd[i] = (t || 0) + hash(i + 77) * 0.9;
      this.pop[i] = -10;
    }
    this.pollen.length = 0;
  };

  // Serbest çizimde: eski çiçekler yerinde kalır, yalnızca yeniler açar
  Scene.prototype.appendData = function (P, t) {
    var old = { jx: this.jx, jy: this.jy, ph: this.ph, pop: this.pop, bd: this.bd, lab: this.lab, n: this.n || 0 };
    this.P = P; this.n = P.n;
    var n = P.n, i;
    this.jx = new Float32Array(n); this.jy = new Float32Array(n);
    this.ph = new Float32Array(n); this.pop = new Float32Array(n); this.bd = new Float32Array(n);
    this.lab = new Int32Array(n).fill(-1);
    for (i = 0; i < n; i++) {
      if (i < old.n) {
        this.jx[i] = old.jx[i]; this.jy[i] = old.jy[i]; this.ph[i] = old.ph[i];
        this.pop[i] = old.pop[i]; this.bd[i] = old.bd[i]; this.lab[i] = old.lab[i];
      } else {
        this.ph[i] = hash(i) * TAU; this.bd[i] = t + Math.random() * 0.25; this.pop[i] = -10;
      }
    }
    this.pollen.length = 0;
  };

  // C: [x0, y0, ...] (dünya koordinatı); now: animasyonsuz
  Scene.prototype.setHives = function (C, now) {
    var K = C ? C.length >> 1 : 0, k;
    if (this.hives.length !== K) {
      this.hives = [];
      for (k = 0; k < K; k++) this.hives.push({ x: C[2 * k], y: C[2 * k + 1], tx: C[2 * k], ty: C[2 * k + 1], lift: 0, sc: 0, pulse: 0 });
      return;
    }
    for (k = 0; k < K; k++) {
      var h = this.hives[k];
      h.tx = C[2 * k]; h.ty = C[2 * k + 1];
      if (now) { h.x = h.tx; h.y = h.ty; }
    }
  };

  Scene.prototype.hiveTargets = function () {
    var C = new Float64Array(this.hives.length * 2);
    this.hives.forEach(function (h, k) { C[2 * k] = h.tx; C[2 * k + 1] = h.ty; });
    return C;
  };

  Scene.prototype.hiveDisplay = function () {
    var C = new Float64Array(this.hives.length * 2);
    this.hives.forEach(function (h, k) { C[2 * k] = h.x; C[2 * k + 1] = h.y; });
    return C;
  };

  Scene.prototype.pulseHives = function () { this.hives.forEach(function (h) { h.pulse = 1; }); };

  Scene.prototype.hitHive = function (x, y) {
    var R = this.hiveR(), best = -1, bd = Infinity;
    for (var k = 0; k < this.hives.length; k++) {
      var h = this.hives[k], dx = x - this.sx(h.x), dy = y - (this.sy(h.y) - R * 0.25), d = dx * dx + dy * dy;
      if (d < bd && d < Math.pow(R * 1.7, 2)) { bd = d; best = k; }
    }
    return best;
  };

  Scene.prototype.hiveR = function () { return clamp(Math.min(this.rect.w, this.rect.h) / 24, 15, 30); };
  Scene.prototype.flowerSize = function () { return clamp(Math.min(this.rect.w, this.rect.h) / (this.n > 200 ? 40 : 32), 11, 24); };

  /* ---- food source'lar (taslak kovan planları) */
  Scene.prototype.initPlans = function (SN) {
    this.plans = [];
    for (var i = 0; i < SN; i++) this.plans.push({ c: null, t: null, bloom: 0, tired: 0, flash: 0, alive: false });
  };

  Scene.prototype.setPlan = function (i, food, mode) {
    var p = this.plans[i];
    if (!p) return;
    p.t = food;
    if (!p.c || mode === 'bloom') { p.c = Float64Array.from(food); p.bloom = 0; p.alive = true; p.tired = 0; }
  };

  Scene.prototype.wiltPlan = function (i, old) {
    for (var k = 0; k < old.length >> 1; k++) {
      for (var q = 0; q < 4; q++) {
        this.fx.push({ kind: 'petal', x: this.sx(old[2 * k]), y: this.sy(old[2 * k + 1]), vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 30, rot: Math.random() * TAU, t: 0, dur: 1.2 });
      }
    }
  };

  /* ---- arılar */
  Scene.prototype.spawnColony = function (SN) {
    this.bees = []; this.employed = []; this.onlookers = [];
    for (var i = 0; i < SN; i++) {
      var e = new Bee('employed', i, this.home.x + (Math.random() - 0.5) * 30, this.home.y + (Math.random() - 0.5) * 20);
      var o = new Bee('onlooker', i, this.home.x + (Math.random() - 0.5) * 30, this.home.y + (Math.random() - 0.5) * 20);
      this.employed.push(e); this.onlookers.push(o); this.bees.push(e, o);
    }
    this.home.on = true;
  };

  Scene.prototype.setBeeSpeed = function (v) { this.bees.forEach(function (b) { b.speed = v; }); };

  /* ---- efektler */
  Scene.prototype.spark = function (wx, wy, color, big) {
    this.fx.push({ kind: 'spark', x: wx, y: wy, color: color || '#FFF2A8', t: 0, dur: big ? 0.9 : 0.6, big: !!big });
  };
  Scene.prototype.cross = function (wx, wy) { this.fx.push({ kind: 'cross', x: wx, y: wy, t: 0, dur: 0.8 }); };
  Scene.prototype.ring = function (wx, wy, color) { this.fx.push({ kind: 'ring', x: wx, y: wy, color: color || '#FFE066', t: 0, dur: 0.9 }); };
  Scene.prototype.cand = function (x0, y0, x1, y1) {
    var f = { kind: 'cand', x0: x0, y0: y0, x1: x1, y1: y1, t: 0, dur: 99, res: 0 };
    this.fx.push(f);
    return f;
  };
  Scene.prototype.label = function (wx, wy, text, color) { this.fx.push({ kind: 'text', x: wx, y: wy, text: text, color: color || '#fff', t: 0, dur: 1.1 }); };

  /* ---- güncelleme */
  Scene.prototype.update = function (dt, t) {
    var i, k;
    if (this.rectT) {
      var r = this.rect, rt = this.rectT, moved = false;
      ['x', 'y', 'w', 'h'].forEach(function (key) {
        var nv = damp(r[key], rt[key], 10, dt);
        if (Math.abs(nv - rt[key]) < 0.3) nv = rt[key];
        if (nv !== r[key]) moved = true;
        r[key] = nv;
      });
      if (moved) this.updateMap();
    }
    for (k = 0; k < this.hives.length; k++) {
      var h = this.hives[k];
      if (h.drag) { h.x = h.tx; h.y = h.ty; h.lift = damp(h.lift, 10, 14, dt); }
      else {
        h.x = damp(h.x, h.tx, this.hiveRate, dt); h.y = damp(h.y, h.ty, this.hiveRate, dt);
        h.lift = damp(h.lift, 0, 10, dt);
      }
      h.sc = Math.min(1, h.sc + dt * 2.6);
      h.pulse = Math.max(0, h.pulse - dt * 1.4);
    }
    this.terrAlpha = damp(this.terrAlpha, this.hives.length && this.terrOn ? 1 : 0, 4, dt);
    if (this.P && this.hives.length) { // çiçeklerin kovanları (ekrandaki kovan konumlarına göre)
      var P = this.P, K = this.hives.length;
      for (i = 0; i < this.n; i++) {
        var best = Infinity, bk = 0;
        for (k = 0; k < K; k++) {
          var dx = P.x[i] - this.hives[k].x, dy = P.y[i] - this.hives[k].y, d = dx * dx + dy * dy;
          if (d < best) { best = d; bk = k; }
        }
        if (this.lab[i] !== bk) { if (this.lab[i] >= 0) this.pop[i] = t; this.lab[i] = bk; }
      }
    } else if (this.lab) this.lab.fill(-1);
    var rate = this.planRate || 12;
    for (i = 0; i < this.plans.length; i++) {
      var p = this.plans[i];
      if (!p.alive) continue;
      p.bloom = Math.min(1, p.bloom + dt * 2.2);
      p.flash = Math.max(0, p.flash - dt * 2);
      for (var d2 = 0; d2 < p.c.length; d2++) p.c[d2] = damp(p.c[d2], p.t[d2], rate, dt);
    }
    for (i = 0; i < this.bees.length; i++) {
      var b = this.bees[i];
      if (b.role === 'onlooker' && b.idle > 1.6 && b.anchor.kind !== 'home') b.anchor = { kind: 'home' };
      if (b.role === 'employed' && b.idle > 2.6 && b.anchor.kind === 'plan') { b.anchor = { kind: 'plan', i: b.anchor.i, c: (b.anchor.c + 1) % this.K }; b.idle = 0; }
      b.update(dt, t, this);
    }
    this.updatePollen(dt);
    for (i = this.fx.length - 1; i >= 0; i--) {
      var f = this.fx[i];
      f.t += dt;
      if (f.kind === 'petal') { f.vy += 60 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.rot += dt * 3; }
      if (f.t >= f.dur) this.fx.splice(i, 1);
    }
    if (this.fx.length > 260) this.fx.splice(0, this.fx.length - 260);
  };

  Scene.prototype.updatePollen = function (dt) {
    var i;
    for (i = this.pollen.length - 1; i >= 0; i--) {
      var q = this.pollen[i];
      q.t += dt / q.dur;
      if (q.t >= 1 || q.k >= this.hives.length) this.pollen.splice(i, 1);
    }
    if (!this.pollenOn || !this.hives.length || !this.n || REDUCED) return;
    this.pollenAcc = (this.pollenAcc || 0) + dt * Math.min(140, 30 + this.n * 0.45);
    while (this.pollenAcc >= 1 && this.pollen.length < 240) {
      this.pollenAcc -= 1;
      var f = (Math.random() * this.n) | 0, k = this.lab[f];
      if (k < 0) continue;
      var h = this.hives[k], len = Math.hypot(this.P.x[f] - h.x, this.P.y[f] - h.y) * this.map.s;
      this.pollen.push({ f: f, k: k, t: 0, dur: clamp(len / 210, 0.35, 2.6), bend: (Math.random() - 0.5) * 0.5 });
    }
    if (this.pollenAcc > 1) this.pollenAcc = 1;
  };

  /* ---- çizim */
  Scene.prototype.draw = function (g, t) {
    var r = this.rect;
    if (!this.P && !this.hives.length) return;
    g.save();
    if (this.framed) { g.beginPath(); roundRect(g, r.x, r.y, r.w, r.h, 26); g.clip(); }
    if (this.linesOn) this.drawLines(g);
    this.drawFlowers(g, t);
    this.drawGhost(g);
    if (this.plansOn) this.drawPlans(g, t);
    this.drawPollen(g);
    if (this.home.on) this.drawHome(g, t);
    this.drawHives(g, t);
    this.drawFx(g, t);
    var bs = clamp(this.hiveR() / 22, 0.75, 1.25);
    for (var i = 0; i < this.bees.length; i++) drawBee(g, this.bees[i], t, bs);
    g.restore();
    if (this.framed) {
      g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2;
      g.beginPath(); roundRect(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 26); g.stroke();
    }
  };

  // Bölgeler (Voronoi) düşük çözünürlükte hesaplanır ve zemine "pişirilir": her karede yeniden ölçeklenmez.
  // Döner: zeminin yeniden çizilmesi gerekip gerekmediğini anlatan anahtar.
  Scene.prototype.terrPrepare = function () {
    var fr = this.framed ? 'F' + Math.round(this.rect.x) + ',' + Math.round(this.rect.y) + ',' + Math.round(this.rect.w) + ',' + Math.round(this.rect.h) : '';
    if (this.terrAlpha < 0.01 || !this.hives.length) { this.tready = false; return fr + 'none'; }
    // çerçevesiz sahnede bölgeler tüm çayıra yayılır; ışık havuzu gibi kovanların çevresinde parlar
    var r = this.framed ? this.rect : { x: 0, y: 0, w: M.W, h: M.H };
    var step = 8, cw = Math.ceil(r.w / step), ch = Math.ceil(r.h / step), K = this.hives.length, k;
    var hx = new Float32Array(K), hy = new Float32Array(K), key = cw + 'x' + ch + ':' + Math.round(r.x) + ':' + Math.round(r.y);
    for (k = 0; k < K; k++) {
      hx[k] = this.sx(this.hives[k].x); hy[k] = this.sy(this.hives[k].y);
      key += ':' + hx[k].toFixed(1) + ',' + hy[k].toFixed(1);
    }
    if (key !== this.tkey) {
      this.tkey = key;
      if (this.terr.width !== cw || this.terr.height !== ch || !this.timg) {
        this.terr.width = cw; this.terr.height = ch; this.timg = this.tctx.createImageData(cw, ch);
      }
      var data = this.timg.data, reach = Math.min(this.rect.w, this.rect.h) * 0.5, p = 0;
      for (var v = 0; v < ch; v++) {
        var py = r.y + (v + 0.5) * step;
        for (var u = 0; u < cw; u++) {
          var px = r.x + (u + 0.5) * step, d1 = Infinity, d2 = Infinity, b1 = 0;
          for (k = 0; k < K; k++) {
            var dx = px - hx[k], dy = py - hy[k], d = dx * dx + dy * dy;
            if (d < d1) { d2 = d1; d1 = d; b1 = k; } else if (d < d2) d2 = d;
          }
          var s1 = Math.sqrt(d1), edge = K > 1 ? clamp(1 - (Math.sqrt(d2) - s1) / 26, 0, 1) : 0;
          var fall = clamp(1.08 - s1 / reach, 0, 1), efade = clamp(1.35 - s1 / (reach * 1.25), 0, 1);
          var c = PAL_RGB[b1 % PAL_RGB.length], w = 0.3 + edge * 0.45;
          data[p++] = c[0] + (255 - c[0]) * w;
          data[p++] = c[1] + (255 - c[1]) * w;
          data[p++] = c[2] + (255 - c[2]) * w;
          data[p++] = Math.round(255 * Math.min(1, 0.5 * fall + 0.3 * edge * edge * efade));
        }
      }
      this.tctx.putImageData(this.timg, 0, 0);
    }
    this.tready = true; this.tdst = [r.x, r.y, cw * step, ch * step];
    return fr + key + ':' + this.terrAlpha.toFixed(2);
  };

  Scene.prototype.terrPaint = function (g) {
    var r = this.rect;
    g.save();
    if (this.framed) {
      g.beginPath(); roundRect(g, r.x, r.y, r.w, r.h, 26); g.clip();
      g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(r.x, r.y, r.w, r.h);
    }
    if (this.tready) {
      g.globalAlpha = this.terrAlpha;
      g.globalCompositeOperation = 'screen';
      g.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in g) g.imageSmoothingQuality = 'high';
      g.drawImage(this.terr, this.tdst[0], this.tdst[1], this.tdst[2], this.tdst[3]);
    }
    g.restore();
  };

  Scene.prototype.drawLines = function (g) {
    var K = this.hives.length;
    if (!K || !this.P) return;
    g.lineWidth = 1;
    for (var k = 0; k < K; k++) {
      var hx = this.sx(this.hives[k].x), hy = this.sy(this.hives[k].y);
      g.strokeStyle = PALETTE[k % PALETTE.length];
      g.globalAlpha = 0.2 * this.terrAlpha;
      g.beginPath();
      for (var i = 0; i < this.n; i++) {
        if (this.lab[i] !== k) continue;
        g.moveTo(this.sx(this.P.x[i]) + this.jx[i], this.sy(this.P.y[i]) + this.jy[i]); g.lineTo(hx, hy);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  Scene.prototype.drawFlowers = function (g, t) {
    if (!this.P) return;
    var P = this.P, shape = this.shape, dpr = SPR.dpr, px = Math.round(this.flowerSize() * dpr);
    var period = TAU / (shape === 'iris' ? 3 : 5), frames = {};
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (var i = 0; i < this.n; i++) {
      var age = t - this.bd[i];
      if (age <= 0) continue;
      var bloom = age < 0.55 ? easeOutBack(age / 0.55) : 1;
      var popAge = t - this.pop[i], pop = popAge < 0.45 ? 1 + 0.45 * Math.sin(popAge / 0.45 * Math.PI) : 1;
      var sc = bloom * pop, x = (this.sx(P.x[i]) + this.jx[i]) * dpr, y = (this.sy(P.y[i]) + this.jy[i]) * dpr;
      var rot = REDUCED ? this.ph[i] : Math.sin(t * 1.25 + this.ph[i]) * 0.22 + this.ph[i];
      var fi = Math.floor((((rot % period) + period) % period) / period * FRAMES) % FRAMES;
      var lab = this.lab[i], fr = frames[lab] || (frames[lab] = getFlowerFrames(lab, shape, px));
      var spr = fr[fi], S = spr.width;
      if (sc > 0.985 && sc < 1.015) g.drawImage(spr, Math.round(x - S / 2), Math.round(y - S / 2));
      else if (sc > 0.02) { var w = S * sc; g.drawImage(spr, x - w / 2, y - w / 2, w, w); }
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  Scene.prototype.drawGhost = function (g) {
    if (!this.ghost) return;
    var R = this.hiveR() * 0.62;
    for (var k = 0; k < this.ghost.length >> 1; k++) {
      var x = this.sx(this.ghost[2 * k]), y = this.sy(this.ghost[2 * k + 1]);
      g.setLineDash([4, 4]); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(90,50,0,0.55)'; g.font = '700 ' + Math.round(R * 0.75) + 'px Fredoka, Nunito, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = 'rgba(255,255,255,0.95)'; g.fillText('sen', x, y + R + 9);
    }
  };

  Scene.prototype.drawPlans = function (g, t) {
    var K = this.K, rr = clamp(this.hiveR() * 0.3, 4.5, 8);
    for (var i = 0; i < this.plans.length; i++) {
      var p = this.plans[i];
      if (!p.alive || !p.c) continue;
      var foc = this.focus === i, a = this.planAlpha * p.bloom * (1 - 0.55 * clamp(p.tired, 0, 1));
      if (foc) a = 1;
      var cx = 0, cy = 0, k;
      for (k = 0; k < K; k++) { cx += this.sx(p.c[2 * k]); cy += this.sy(p.c[2 * k + 1]); }
      cx /= K; cy /= K;
      g.strokeStyle = foc ? 'rgba(255,240,170,0.95)' : 'rgba(255,255,255,' + (a * 0.32) + ')';
      g.lineWidth = foc ? 2 : 1;
      g.beginPath();
      for (k = 0; k < K; k++) { g.moveTo(cx, cy); g.lineTo(this.sx(p.c[2 * k]), this.sy(p.c[2 * k + 1])); }
      g.stroke();
      for (k = 0; k < K; k++) {
        var x = this.sx(p.c[2 * k]), y = this.sy(p.c[2 * k + 1]), s = rr * (0.4 + 0.6 * p.bloom) * (foc ? 1.35 : 1);
        if (p.flash > 0 || foc) {
          g.fillStyle = 'rgba(255,230,120,' + (0.35 * Math.max(p.flash, foc ? 0.8 : 0)) + ')';
          g.beginPath(); g.arc(x, y, s * 2.4, 0, TAU); g.fill();
        }
        g.beginPath(); hexPath(g, x, y, s, Math.PI / 6);
        g.fillStyle = 'rgba(255,205,70,' + (a * 0.55) + ')'; g.fill();
        g.strokeStyle = 'rgba(255,255,255,' + Math.min(1, a + 0.1) + ')'; g.lineWidth = foc ? 2 : 1.3; g.stroke();
      }
      if (foc) {
        g.font = '700 13px Fredoka, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(70,40,0,0.75)'; g.fillText('#' + (i + 1), cx + 1, cy + 1);
        g.fillStyle = '#FFF6D0'; g.fillText('#' + (i + 1), cx, cy);
      }
    }
  };

  Scene.prototype.drawPollen = function (g) {
    if (!this.pollen.length) return;
    var spr = SPR.glow, base = clamp(this.hiveR() / 4, 4, 8);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (var i = 0; i < this.pollen.length; i++) {
      var q = this.pollen[i], h = this.hives[q.k];
      if (!h) continue;
      var x0 = this.sx(this.P.x[q.f]) + this.jx[q.f], y0 = this.sy(this.P.y[q.f]) + this.jy[q.f];
      var x1 = this.sx(h.x), y1 = this.sy(h.y) - this.hiveR() * 0.3;
      var mx = (x0 + x1) / 2 - (y1 - y0) * q.bend, my = (y0 + y1) / 2 + (x1 - x0) * q.bend;
      var u = q.t * q.t * (3 - 2 * q.t), iu = 1 - u;
      var x = iu * iu * x0 + 2 * iu * u * mx + u * u * x1, y = iu * iu * y0 + 2 * iu * u * my + u * u * y1;
      var s = base * (0.6 + 0.8 * Math.sin(q.t * Math.PI));
      g.globalAlpha = 0.85;
      g.drawImage(spr, x - s, y - s, s * 2, s * 2);
    }
    g.restore();
  };

  function homeSprite() {
    var dpr = SPR.dpr, W = 90, H = 80, c = makeCanvas(Math.ceil(W * dpr), Math.ceil(H * dpr)), g = c.getContext('2d');
    g.scale(dpr, dpr);
    var x = W / 2, y = 30, r = 8.5, pos = [[0, 0], [1, 0], [-1, 0], [0.5, -0.87], [-0.5, -0.87], [0.5, 0.87], [-0.5, 0.87]];
    g.fillStyle = 'rgba(20,45,8,0.25)'; g.beginPath(); g.ellipse(x + 3, y + 22, 30, 7, 0, 0, TAU); g.fill();
    for (var i = 0; i < pos.length; i++) {
      var hx = x + pos[i][0] * r * 1.78, hy = y + pos[i][1] * r * 1.78;
      g.beginPath(); hexPath(g, hx, hy, r, Math.PI / 6);
      var gl = g.createLinearGradient(hx, hy - r, hx, hy + r);
      gl.addColorStop(0, '#FFE28A'); gl.addColorStop(1, '#E8A21E');
      g.fillStyle = gl; g.fill();
      g.strokeStyle = '#B8730A'; g.lineWidth = 1.4; g.stroke();
    }
    g.font = '700 11px Fredoka, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top';
    g.fillStyle = 'rgba(40,60,10,0.6)'; g.fillText('dans pisti', x + 1, y + 26);
    g.fillStyle = '#FFFBEA'; g.fillText('dans pisti', x, y + 25);
    return c;
  }

  Scene.prototype.drawHome = function (g) {
    if (!SPR.home) SPR.home = homeSprite();
    g.drawImage(SPR.home, this.home.x - 45, this.home.y - 30, 90, 80);
  };

  Scene.prototype.drawHives = function (g, t) {
    var R = this.hiveR();
    for (var k = 0; k < this.hives.length; k++) {
      var h = this.hives[k], x = this.sx(h.x), y = this.sy(h.y);
      if (h.pulse > 0) {
        g.strokeStyle = 'rgba(255,236,140,' + h.pulse + ')'; g.lineWidth = 3;
        g.beginPath(); g.arc(x, y, R * (1.2 + (1 - h.pulse) * 1.6), 0, TAU); g.stroke();
      }
      var bob = this.bob ? Math.sin(t * 3 + k) * 2.5 : 0;
      drawSkep(g, x, y, R, this.style, k, { lift: h.lift + bob, scale: easeOutBack(Math.min(1, h.sc)), alpha: this.hiveAlpha });
    }
  };

  Scene.prototype.drawFx = function (g, t) {
    for (var i = 0; i < this.fx.length; i++) {
      var f = this.fx[i], u = f.t / f.dur, x, y, k;
      if (f.kind === 'spark') {
        x = this.sx(f.x); y = this.sy(f.y);
        var n = f.big ? 10 : 6, rad = (f.big ? 26 : 16) * Math.sqrt(u);
        g.strokeStyle = f.color; g.globalAlpha = 1 - u; g.lineWidth = f.big ? 2.6 : 2;
        g.beginPath();
        for (k = 0; k < n; k++) {
          var a = k / n * TAU + f.dur;
          g.moveTo(x + Math.cos(a) * rad * 0.45, y + Math.sin(a) * rad * 0.45); g.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
        }
        g.stroke(); g.globalAlpha = 1;
      } else if (f.kind === 'cross') {
        x = this.sx(f.x); y = this.sy(f.y);
        g.strokeStyle = 'rgba(230,40,60,' + (1 - u) + ')'; g.lineWidth = 3; var s = 6;
        g.beginPath(); g.moveTo(x - s, y - s); g.lineTo(x + s, y + s); g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); g.stroke();
      } else if (f.kind === 'ring') {
        x = this.sx(f.x); y = this.sy(f.y);
        g.strokeStyle = f.color; g.globalAlpha = 1 - u; g.lineWidth = 3;
        g.beginPath(); g.arc(x, y, 10 + u * 40, 0, TAU); g.stroke(); g.globalAlpha = 1;
      } else if (f.kind === 'petal') {
        g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.globalAlpha = 1 - u;
        g.fillStyle = '#C9C2A6'; g.beginPath(); g.ellipse(0, 0, 5, 2.5, 0, 0, TAU); g.fill(); g.restore();
      } else if (f.kind === 'text') {
        x = this.sx(f.x); y = this.sy(f.y) - 18 - u * 26;
        g.globalAlpha = 1 - u * u; g.font = '700 18px Fredoka, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(40,30,0,0.5)'; g.fillText(f.text, x + 1, y + 2);
        g.fillStyle = f.color; g.fillText(f.text, x, y); g.globalAlpha = 1;
      } else if (f.kind === 'cand') {
        var x0 = this.sx(f.x0), y0 = this.sy(f.y0), x1 = this.sx(f.x1), y1 = this.sy(f.y1);
        var col = f.res > 0 ? '80,220,120' : f.res < 0 ? '240,70,80' : '255,255,255';
        var al = f.res ? Math.max(0, 1 - (f.t - f.tRes) / 0.7) : 1;
        if (f.res && al <= 0) { f.dur = 0; continue; }
        g.globalAlpha = al;
        g.strokeStyle = 'rgba(' + col + ',0.95)'; g.lineWidth = 2.2; g.setLineDash([5, 4]);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
        var ang = Math.atan2(y1 - y0, x1 - x0);
        g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 - Math.cos(ang - 0.45) * 9, y1 - Math.sin(ang - 0.45) * 9);
        g.moveTo(x1, y1); g.lineTo(x1 - Math.cos(ang + 0.45) * 9, y1 - Math.sin(ang + 0.45) * 9); g.stroke();
        var pr = 13 + Math.sin(f.t * 10) * 2;
        g.beginPath(); g.arc(x1, y1, pr + 6, 0, TAU);
        g.fillStyle = 'rgba(' + col + ',0.18)'; g.fill();
        g.beginPath(); hexPath(g, x1, y1, pr, Math.PI / 6);
        g.fillStyle = 'rgba(' + col + ',0.3)'; g.fill(); g.lineWidth = 2.6; g.stroke();
        g.beginPath(); hexPath(g, x0, y0, 7, Math.PI / 6); g.lineWidth = 1.6; g.stroke();
        g.globalAlpha = 1;
      }
    }
  };

  /* ------------------------------------------------------------------ Meadow (tüm canvas) */
  var M = { canvas: null, ctx: null, W: 0, H: 0, dpr: 1, bg: null, ground: null, gctx: null, gkey: null, gT: -1, clouds: [], motes: [], confetti: [], ema: 1 / 60, lite: false, slowT: 0, fastT: 0 };

  function cloudSprite() {
    var c = makeCanvas(96, 96), g = c.getContext('2d'), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    gr.addColorStop(0, 'rgba(15,45,25,0.11)'); gr.addColorStop(0.6, 'rgba(15,45,25,0.05)'); gr.addColorStop(1, 'rgba(15,45,25,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
    return c;
  }

  M.init = function (canvas) {
    M.canvas = canvas; M.ctx = canvas.getContext('2d');
    M.resize();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { SPR.home = null; });
    SPR.cloud = cloudSprite();
    for (var i = 0; i < 3; i++) M.clouds.push({ x: Math.random() * M.W, y: Math.random() * M.H, r: 200 + Math.random() * 160, v: 8 + Math.random() * 10 });
    for (i = 0; i < 28; i++) M.motes.push({ x: Math.random() * M.W, y: Math.random() * M.H, vx: 6 + Math.random() * 14, vy: -4 - Math.random() * 10, ph: Math.random() * TAU, r: 1 + Math.random() * 2.2 });
  };

  M.resize = function () {
    var dpr = Math.min(2, root.devicePixelRatio || 1), W = root.innerWidth, H = root.innerHeight;
    M.dpr = dpr; M.W = W; M.H = H;
    M.canvas.width = Math.round(W * dpr); M.canvas.height = Math.round(H * dpr);
    M.canvas.style.width = W + 'px'; M.canvas.style.height = H + 'px';
    SPR.flowers = {}; SPR.bees = {}; SPR.home = null;
    if (SPR.dpr !== dpr || !SPR.glow) { SPR.dpr = dpr; SPR.glow = glowSprite(); SPR.red = redGlowSprite(); }
    M.bg = makeBackground(W, H, dpr);
    M.ground = makeCanvas(M.bg.width, M.bg.height); M.gctx = M.ground.getContext('2d'); M.gkey = null;
  };

  M.burst = function (x, y, n) {
    if (REDUCED) n = Math.min(n, 20);
    var cols = ['#FFC21A', '#FF9A1F', '#FFE680', '#FF4F8B', '#8F5BFF', '#1C9BFF', '#FFFFFF'];
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, v = 260 + Math.random() * 520;
      M.confetti.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 380, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12, c: cols[i % cols.length], s: 5 + Math.random() * 7, life: 0, hex: Math.random() < 0.6 });
    }
  };

  M.draw = function (scenes, t, dt) {
    var g = M.ctx, i, key = '';
    // kare süresi uzunsa (GPU'suz bilgisayarlar) süsleri azalt
    if (dt > 0) {
      M.ema += (dt - M.ema) * 0.05;
      if (M.ema > 1 / 38) { M.slowT += dt; M.fastT = 0; } else if (M.ema < 1 / 52) { M.fastT += dt; M.slowT = 0; }
      if (!M.lite && M.slowT > 1.5) M.lite = true;
      if (M.lite && M.fastT > 5) M.lite = false;
    }
    for (i = 0; i < scenes.length; i++) key += scenes[i].terrPrepare() + '|';
    if (key !== M.gkey && (M.gkey === null || t - M.gT > (M.lite ? 0.12 : 0.05) || t < M.gT)) {
      var gg = M.gctx;
      gg.setTransform(1, 0, 0, 1, 0, 0);
      gg.drawImage(M.bg, 0, 0);
      gg.setTransform(M.dpr, 0, 0, M.dpr, 0, 0);
      for (i = 0; i < scenes.length; i++) scenes[i].terrPaint(gg);
      M.gkey = key; M.gT = t;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(M.ground, 0, 0);
    g.setTransform(M.dpr, 0, 0, M.dpr, 0, 0);
    for (i = 0; i < scenes.length; i++) scenes[i].draw(g, t);
    if (!REDUCED && !M.lite) {
      for (i = 0; i < M.clouds.length; i++) { // bulut gölgeleri
        var c = M.clouds[i];
        c.x += c.v * dt;
        if (c.x - c.r > M.W) { c.x = -c.r; c.y = Math.random() * M.H; }
        g.drawImage(SPR.cloud, c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
      }
      g.save(); g.globalCompositeOperation = 'lighter';
      for (i = 0; i < M.motes.length; i++) { // havada uçuşan polen tozları
        var m = M.motes[i];
        m.x += m.vx * dt + Math.sin(t + m.ph) * 0.3; m.y += m.vy * dt;
        if (m.x > M.W + 10) m.x = -10;
        if (m.y < -10) m.y = M.H + 10;
        var tw = 0.16 + 0.14 * Math.sin(t * 2 + m.ph * 3), s = m.r * 3;
        g.globalAlpha = tw; g.drawImage(SPR.glow, m.x - s, m.y - s, s * 2, s * 2);
      }
      g.restore();
    }
    if (M.confetti.length) {
      for (i = M.confetti.length - 1; i >= 0; i--) {
        var p = M.confetti[i];
        p.life += dt; p.vy += 900 * dt; p.vx *= 1 - dt * 0.8; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        if (p.y > M.H + 30 || p.life > 4) { M.confetti.splice(i, 1); continue; }
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.c;
        g.beginPath();
        if (p.hex) hexPath(g, 0, 0, p.s, 0); else g.ellipse(0, 0, p.s * 0.6, p.s, 0, 0, TAU);
        g.fill(); g.restore();
      }
    }
  };

  root.Meadow = { M: M, Scene: Scene, PALETTE: PALETTE, drawSkep: drawSkep, hexPath: hexPath, REDUCED: REDUCED, shade: shade };
}(typeof self !== 'undefined' ? self : this));
