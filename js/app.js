/* Arı Kolonisi: oyun akışı, arayüz ve bilim masası.
 *
 * Karşılaştırma kuralı: iki algoritma aynı FE saatiyle ilerler. Hedef, bilinen en iyi SSE'nin %1 yakınıdır
 * (ekranda 100 bal). Hedefe daha az FE ile ulaşan kazanır; FE sınırı yalnızca süre sınırıdır.
 */
(function () {
  'use strict';
  var E = window.Engine, LEVELS = window.LEVELS, MW = window.Meadow, M = MW.M, Sfx = window.Sfx;
  var body = document.body, canvas = document.getElementById('meadow');
  var TARGET = 1.01;
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function ratingOf(h) { return E.stars(Math.round(h)); } // ekranda görülen (yuvarlanmış) bal ile tutarlı
  function two(n) { return n < 10 ? '0' + n : String(n); }

  /* ------------------------------------------------------------------ kayıt */
  var KEY = 'ari-kolonisi-v1';
  var store = (function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
  store.stars = store.stars || {};
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* gizli sekme */ } }
  Sfx.on = store.sound !== false;
  Sfx.voice = !!store.voice;

  /* ------------------------------------------------------------------ sayı biçimi (tr-TR) */
  var NF0 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
  var NF1 = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var NF2 = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var NF3 = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  function f0(v) { return NF0.format(v); }
  function f2(v) { return NF2.format(v); }
  function f3(v) { return NF3.format(v); }
  function fse(v) { return v >= 100 ? NF1.format(v) : f2(v); }

  /* ------------------------------------------------------------------ küçük parçalar */
  function icon(id) { return '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function cellsHTML(n, cls) {
    var s = '<span class="cells ' + (cls || '') + '" role="img" aria-label="3 üzerinden ' + n + '">';
    for (var i = 0; i < 3; i++) s += '<i class="' + (i < n ? 'on' : '') + '"></i>';
    return s + '</span>';
  }

  function makeMeter(el, label) {
    el.innerHTML = '<div class="meter-top"><span class="meter-lbl">' + label + '</span><span class="meter-val"><b>0</b><small>/100</small></span></div>' +
      '<div class="meter-bar"><i></i></div><div class="meter-sub"></div>';
    var num = el.querySelector('b'), bar = el.querySelector('.meter-bar i'), sub = el.querySelector('.meter-sub'), lbl = el.querySelector('.meter-lbl'), cur = -1;
    return {
      set: function (v, s) {
        v = clamp(v || 0, 0, 100);
        bar.style.width = v.toFixed(1) + '%';
        var r = Math.round(v);
        if (r !== cur) { num.textContent = r; cur = r; }
        if (s !== undefined) sub.textContent = s;
      },
      label: function (t) { lbl.textContent = t; },
      flash: function () { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    };
  }

  /* ------------------------------------------------------------------ durum */
  var G = {
    mode: 'home', sub: '', li: 0, level: null, P: null, K: 3, ref: Infinity, refC: null, target: Infinity,
    scenes: [], main: null, rob: null,
    abc: null, abcScene: null, abcKind: '', speed: 'auto', slow: null, stepReq: false,
    clock: 0, clockT: 0,
    player: null, playerSSE: 0, playerHoney: 0,
    robot: null, fair: false, raceStartC: null,
    drag: null, paint: null, focus: -1,
    free: { K: 3, flat: [] },
    labOpen: false,
    params: { SN: 10, limit: 60, maxFE: 6000 },
    t: 0, demoRestart: 0, resultTimer: 0, lastPulse: 0, coachLevel: -1
  };
  var meter = makeMeter($('meterMain'), 'Senin balın');

  /* ------------------------------------------------------------------ yardımcı arayüz */
  var coachText = $('coachText'), coachEl = $('coach'), lastSaid = '';
  function coach(main, small) {
    coachText.innerHTML = main + (small ? '<small>' + small + '</small>' : '');
    coachEl.classList.remove('bump'); void coachEl.offsetWidth; coachEl.classList.add('bump');
    if (main !== lastSaid) { lastSaid = main; Sfx.say(main + (small ? ' ' + small : '')); }
  }

  var toastTimer = 0;
  function toast(msg) {
    var el = $('toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  function setActions(list) {
    var el = $('actions');
    el.innerHTML = '';
    list.forEach(function (a) {
      if (a.node) { el.appendChild(a.node); return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (a.cls || '');
      if (a.id) b.id = a.id;
      b.innerHTML = (a.icon ? icon(a.icon) : '') + '<span>' + a.label + '</span>';
      b.addEventListener('click', function () { Sfx.click(); a.onClick(b); });
      el.appendChild(b);
    });
  }

  function setMode(mode, sub) {
    G.mode = mode; G.sub = sub || '';
    Array.prototype.slice.call(body.classList).forEach(function (c) { if (c.indexOf('mode-') === 0) body.classList.remove(c); });
    body.classList.add('mode-' + mode);
    if (sub) body.classList.add('mode-' + mode + '-' + sub);
    var race = mode === 'race';
    $('tagRobot').hidden = !race; $('tagBees').hidden = !race; $('vsBadge').hidden = !race;
  }

  function cssLen(name) {
    var v = getComputedStyle(body).getPropertyValue(name).trim();
    if (!v) return 0;
    if (v.slice(-2) === 'vh') return parseFloat(v) * innerHeight / 100;
    return parseFloat(v) || 0;
  }

  function layout(now) {
    var W = innerWidth, H = innerHeight;
    var top = cssLen('--in-top'), bottom = cssLen('--in-bottom'), right = cssLen('--in-right'), left = cssLen('--in-left');
    var labw = cssLen('--labw'), labh = cssLen('--labh');
    var area = { x: left, y: top, w: Math.max(80, W - left - right - labw), h: Math.max(80, H - top - bottom - labh) };
    if (G.mode === 'race' && G.rob) {
      var portrait = area.w < area.h * 1.1, gap = 18, r1, r2;
      if (!portrait) {
        var hw = (area.w - gap) / 2;
        r1 = { x: area.x, y: area.y, w: hw, h: area.h }; r2 = { x: area.x + hw + gap, y: area.y, w: hw, h: area.h };
      } else {
        var tagH = 62, hh = (area.h - gap - tagH) / 2;
        r1 = { x: area.x, y: area.y, w: area.w, h: hh }; r2 = { x: area.x, y: area.y + hh + gap + tagH, w: area.w, h: hh };
      }
      G.rob.setRect(r1, now); G.main.setRect(r2, now);
      placeTags(r1, r2, portrait);
    } else if (G.main) G.main.setRect(area, now);
  }

  function placeTags(r1, r2, portrait) {
    var a = $('tagRobot'), b = $('tagBees'), vs = $('vsBadge');
    if (!portrait) {
      a.style.left = (r1.x + r1.w / 2) + 'px'; a.style.top = (r1.y - 66) + 'px';
      b.style.left = (r2.x + r2.w / 2) + 'px'; b.style.top = (r2.y - 66) + 'px';
      vs.style.left = (r1.x + r1.w + 9) + 'px'; vs.style.top = (r1.y + r1.h / 2) + 'px';
    } else {
      a.style.left = (r1.x + r1.w / 2) + 'px'; a.style.top = (r1.y + 6) + 'px';
      b.style.left = (r2.x + r2.w / 2) + 'px'; b.style.top = (r2.y - 60) + 'px';
      vs.style.left = (r1.x + r1.w - 30) + 'px'; vs.style.top = (r1.y + r1.h + 9) + 'px';
    }
  }

  /* ------------------------------------------------------------------ ekranlar */
  function stopRun() {
    G.abc = null; G.abcScene = null; G.slow = null; G.robot = null; G.drag = null; G.paint = null;
    G.demoRestart = 0; G.focus = -1;
    clearTimeout(G.resultTimer);
    hideHand();
    Sfx.buzz(0);
  }

  function goHome() {
    closeModal(); stopRun();
    setMode('home');
    var sc = new MW.Scene({ style: 'bee' });
    sc.pad = 0.08; sc.planAlpha = 0.7;
    G.scenes = [sc]; G.main = sc; G.rob = null;
    homeDemo(sc);
    layout(true);
  }

  function homeDemo(sc) {
    var r = E.makeRng((Math.random() * 1e9) >>> 0), K = 4 + r.int(2), spec = [];
    for (var k = 0; k < K; k++) {
      var a = (k / K) * Math.PI * 2 + r() * 0.6;
      spec.push({ x: 8 + Math.cos(a) * 6.6, y: 4.5 + Math.sin(a) * 3.5, sd: 0.55 + r() * 0.3, n: 30 + r.int(16) });
    }
    var P = E.blobs(spec, r.int(1e9));
    sc.world = { xmin: 0, xmax: 16, ymin: 0, ymax: 9 };
    sc.setData(P, K, null, G.t);
    sc.setHives(null);
    G.P = P; G.K = K; G.target = -Infinity;
    startABC(sc, P, K, { SN: 12, limit: 50, maxFE: 4200 }, 'demo');
  }

  function goLevels() {
    closeModal();
    if (G.mode !== 'home' && G.mode !== 'levels') goHome();
    setMode('levels');
    buildLevelGrid();
    layout(false);
  }

  function buildLevelGrid() {
    var grid = $('levelGrid');
    grid.innerHTML = '';
    LEVELS.forEach(function (L, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'lvcard';
      b.setAttribute('aria-label', (i + 1) + '. çayır: ' + L.name);
      b.innerHTML = '<canvas width="480" height="256"></canvas><span class="lvmeta"><span class="lvno">' + two(i + 1) + '</span>' + cellsHTML(store.stars[L.id] || 0) + '</span>' +
        '<span class="lvtitle">' + L.name + '</span><span class="lvblurb">' + L.blurb + '</span>';
      b.addEventListener('click', function () { Sfx.click(); startPlay(i); });
      grid.appendChild(b);
      drawPreview(b.querySelector('canvas'), L.make(), L.iris);
    });
    var f = document.createElement('button');
    f.type = 'button'; f.className = 'lvcard';
    f.innerHTML = '<canvas width="480" height="256"></canvas><span class="lvmeta"><span class="lvno">+</span></span>' +
      '<span class="lvtitle">Kendi verin</span><span class="lvblurb">Çiçekleri sen ek, kovan sayısını sen seç</span>';
    f.addEventListener('click', function () { Sfx.click(); startFree(); });
    grid.appendChild(f);
    drawPreview(f.querySelector('canvas'), null, false);
  }

  function drawPreview(cv, P, iris) {
    var g = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 26;
    var bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#8FC765'); bg.addColorStop(1, '#5E9E45');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    if (!P) {
      g.strokeStyle = 'rgba(254,254,251,0.8)'; g.setLineDash([8, 8]); g.lineWidth = 2;
      g.strokeRect(pad, pad, W - 2 * pad, H - 2 * pad); g.setLineDash([]);
      g.fillStyle = '#FEFEFB'; g.font = '600 64px "Libre Franklin", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('+', W / 2, H / 2 + 2);
      return;
    }
    var b = E.bounds(P), s = Math.min((W - 2 * pad) / (b.xmax - b.xmin), (H - 2 * pad) / (b.ymax - b.ymin));
    var ox = (W - (b.xmax - b.xmin) * s) / 2, oy = (H - (b.ymax - b.ymin) * s) / 2;
    for (var i = 0; i < P.n; i++) {
      var x = ox + (P.x[i] - b.xmin) * s, y = H - (oy + (P.y[i] - b.ymin) * s);
      g.fillStyle = iris ? '#E2D3FF' : '#FEFEFB';
      g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#F2B01E'; g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill();
    }
  }

  function updateLevelChip() {
    var L = G.level;
    $('lvNum').textContent = G.li === 'free' ? '+' : two(G.li + 1);
    $('lvName').textContent = L ? L.name : '';
    $('lvStars').innerHTML = L && L.id !== 'free' ? cellsHTML(store.stars[L.id] || 0) : '';
  }

  /* ---- oyun: kovanları yerleştir → arıları çağır → sonuç */
  function setReference(P, K) {
    var ref = E.reference(P, K, 60, 7);
    G.ref = ref.sse; G.refC = ref.C; G.target = ref.sse * TARGET;
  }

  function startPlay(li) {
    closeModal(); stopRun();
    var L = LEVELS[li];
    G.li = li; G.level = L; G.K = L.K;
    G.P = L.make();
    setReference(G.P, G.K);
    var sc = new MW.Scene({ style: 'bee', shape: L.iris ? 'iris' : 'daisy' });
    sc.setData(G.P, G.K, L.trap, G.t);
    G.scenes = [sc]; G.main = sc; G.rob = null;
    G.params.maxFE = L.maxFE; syncParamsUI();
    setMode('play', 'try');
    layout(true);
    updateLevelChip();
    enterTry(null);
  }

  function startHives(sc, K) {
    var b = sc.bounds || sc.world, C = new Float64Array(2 * K), w = b.xmax - b.xmin, h = b.ymax - b.ymin;
    for (var k = 0; k < K; k++) {
      C[2 * k] = b.xmin + w * (0.5 + (k - (K - 1) / 2) * Math.min(0.16, 0.7 / K));
      C[2 * k + 1] = b.ymin - h * 0.035;
    }
    return C;
  }

  function enterTry(prevC) {
    var sc = G.main;
    G.abc = null; G.slow = null;
    sc.plans = []; sc.bees = []; sc.employed = []; sc.onlookers = []; sc.home.on = false; sc.ghost = null; sc.focus = -1;
    sc.hives = [];
    var C = prevC ? Float64Array.from(prevC) : startHives(sc, G.K);
    sc.setHives(C, true);
    sc.bob = true;
    G.player = Float64Array.from(C);
    setMode(G.mode === 'free' ? 'free' : 'play', 'try');
    G.coachLevel = -1;
    meter.label('Senin balın');
    updatePlayerHoney(true);
    coach('Kovanları sürükleyip çiçek gruplarının ortasına yerleştir.', 'Her çiçek en yakın kovana gider. Yollar kısaldıkça bal artar.');
    setActions([{ label: 'Arıları çağır', icon: 'i-bee', cls: 'btn-honey btn-lg attn', id: 'bCall', onClick: callBees }]);
    labReset();
    if (!store.dragged) setTimeout(showHand, 900);
  }

  function updatePlayerHoney(silent) {
    G.playerSSE = E.sse(G.P, G.player, G.K);
    G.playerHoney = E.honey(G.ref, G.playerSSE);
    meter.set(G.playerHoney, 'SSE ' + fse(G.playerSSE));
    var lvl = ratingOf(G.playerHoney);
    if (silent) { G.coachLevel = lvl; return; }
    if (lvl > G.coachLevel) {
      if (lvl === 3) { coach('Optimuma çok yakınsın.', 'Şimdi arıları çağırıp karşılaştır.'); meter.flash(); }
      else if (lvl === 2) coach('Optimuma yaklaştın.', 'Kovanları biraz daha ortalamayı dene.');
      else if (lvl === 1) coach('Bal artıyor.', 'Her kovanı bir çiçek grubunun ortasına taşı.');
    }
    G.coachLevel = Math.max(G.coachLevel, lvl);
  }

  function callBees() {
    if (G.sub !== 'try') return;
    hideHand();
    var sc = G.main;
    G.player = sc.hiveTargets();
    G.playerSSE = E.sse(G.P, G.player, G.K);
    G.playerHoney = E.honey(G.ref, G.playerSSE);
    sc.ghost = Float64Array.from(G.player); sc.bob = false;
    rerunBees();
  }

  function rerunBees() {
    clearTimeout(G.resultTimer);
    setMode(G.mode, 'bees');
    meter.label('Arıların balı');
    startABC(G.main, G.P, G.K, G.params, 'play');
    coach('Koloni çalışıyor.', 'Her arı bir çözümü dener; iyi çözümler daha çok arı çeker. Hedef: 100 bal.');
    setActions([{ label: 'Sonuca atla', icon: 'i-next', onClick: skipToEnd }]);
  }

  /* ------------------------------------------------------------------ ABC ve ortak FE saati */
  function startABC(sc, P, K, p, kind) {
    var abc = new E.ABC(P, K, { SN: p.SN, limit: p.limit, maxFE: p.maxFE });
    G.abc = abc; G.abcScene = sc; G.abcKind = kind; G.slow = null; G.stepReq = false;
    G.clock = 0; G.clockT = 0;
    sc.hives = []; sc.focus = G.focus = -1;
    sc.initPlans(abc.SN); sc.spawnColony(abc.SN); sc.plansOn = true;
    tuneSpeed();
    if (kind !== 'demo') labReset();
  }

  function tuneSpeed() {
    var sc = G.abcScene;
    if (!sc) return;
    var sp = G.abcKind === 'demo' ? 'demo' : G.speed;
    sc.setBeeSpeed({ step: 300, slow: 300, mid: 380, fast: 560, auto: 440, demo: 320 }[sp]);
    sc.planRate = { step: 6, slow: 6, mid: 10, fast: 16, auto: 13, demo: 8 }[sp];
    sc.hiveRate = sp === 'slow' || sp === 'step' ? 6 : 9;
  }

  // Otomatik hız: başta yavaş (robotun adımları ve initialization görülsün), sonra hızlanır.
  function clockRate(t) {
    if (t < 1.5) return 6;
    if (t < 5.5) return lerp(6, 260, smooth((t - 1.5) / 4));
    return lerp(260, 1800, smooth((t - 5.5) / 5));
  }

  function beesRunning() { var A = G.abc; return !!(A && !A.done && !A.finished); }

  function drive(dt) {
    var A = G.abc;
    if (!A) return;
    var sp = G.abcKind === 'demo' ? 'demo' : G.speed, slowMode = sp === 'slow' || sp === 'step';
    if (slowMode && (beesRunning() || G.slow)) {
      driveSlow(dt);
      G.clock = Math.max(G.clock, A.fe);
    } else {
      G.clockT += dt;
      var rate = sp === 'demo' ? 70 : sp === 'mid' ? 24 : sp === 'fast' ? 1500 : clockRate(G.clockT);
      if (!beesRunning()) rate = Math.max(rate, clockRate(G.clockT)); // arılar bittiyse robot beklemeden ilerlesin
      G.clock += rate * dt;
      if (beesRunning()) stepBeesTo(G.clock, sp === 'mid' ? 'mid' : 'fast');
    }
    if (G.robot && !G.robot.done) stepRobotTo(G.clock);
    if ((A.done || A.finished) && !A.reported && !G.slow) onAbcDone();
  }

  function stepBeesTo(limitFE, mode) {
    var A = G.abc, n = 0;
    while (beesRunning() && A.fe < limitFE && n < 8000) {
      var ev = A.step();
      if (!ev) break;
      n++;
      commitEvent(ev, mode);
      if (checkBeesTarget()) break;
    }
  }

  function checkBeesTarget() {
    var A = G.abc;
    if (!A || G.abcKind === 'demo' || A.finished || !(A.bestF <= G.target)) return false;
    A.finished = true; A.hitFE = A.fe;
    beesArrived();
    return true;
  }

  function driveSlow(dt) {
    var A = G.abc, s = G.slow, sc = G.abcScene;
    if (!s) {
      if (!beesRunning()) return;
      if (G.speed === 'step' && !G.stepReq) return;
      G.stepReq = false;
      var ev = A.step();
      if (!ev) return;
      s = G.slow = { ev: ev, stage: 'fly', t: 0, bee: null, fx: null };
      labEvent(ev, 'slow');
      if (ev.type === 'init' || ev.type === 'scout') {
        commitEvent(ev, 'slow-nolab');
        checkBeesTarget();
        s.stage = 'hold'; s.t = ev.type === 'scout' ? -0.9 : -0.25;
        return;
      }
      s.bee = ev.type === 'employed' ? sc.employed[ev.i] : sc.onlookers[ev.bee];
      s.bee.go({ kind: 'plan', i: ev.i, c: ev.center }, 1.4);
      if (G.focus < 0) sc.focus = ev.i;
      return;
    }
    s.t += dt;
    var e = s.ev;
    if (s.stage === 'fly') {
      var p = sc.plans[e.i], tx = sc.sx(p.c[2 * e.center]), ty = sc.sy(p.c[2 * e.center + 1]);
      if (Math.hypot(s.bee.x - tx, s.bee.y - ty) < 14 || s.t > 1.1) {
        s.stage = 'show'; s.t = 0;
        s.fx = sc.cand(e.prev[2 * e.center], e.prev[2 * e.center + 1], e.cand[2 * e.center], e.cand[2 * e.center + 1]);
        Sfx.tick();
      }
    } else if (s.stage === 'show') {
      if (s.t > 0.6) {
        s.fx.res = e.accepted ? 1 : -1; s.fx.tRes = s.fx.t;
        commitEvent(e, 'slow-nolab');
        checkBeesTarget();
        s.stage = 'hold'; s.t = 0;
      }
    } else if (s.t > 0.45) {
      G.slow = null;
      if (G.focus < 0) sc.focus = -1;
    }
  }

  function commitEvent(ev, mode) {
    var sc = G.abcScene, A = G.abc, bee, slow = mode === 'slow-nolab';
    if (ev.type === 'init') {
      sc.setPlan(ev.i, ev.food, 'bloom');
      bee = sc.employed[ev.i];
      bee.go({ kind: 'plan', i: ev.i, c: 0 }, 0.8);
    } else if (ev.type === 'scout') {
      sc.wiltPlan(ev.i, ev.old);
      sc.setPlan(ev.i, ev.food, 'bloom');
      bee = sc.employed[ev.i];
      bee.scout = 1.6; bee.trail.length = 0;
      bee.go({ kind: 'plan', i: ev.i, c: 0 }, 1.2);
      if (mode !== 'silent' && G.abcKind !== 'demo') Sfx.scout();
      labFlash(ev.i, 'scout');
    } else {
      var p = sc.plans[ev.i];
      if (ev.accepted) sc.setPlan(ev.i, ev.food, 'move');
      p.tired = ev.trial / A.limit;
      p.flash = slow ? 1 : 0.6;
      if (!slow) {
        bee = ev.type === 'employed' ? sc.employed[ev.i] : sc.onlookers[ev.bee];
        bee.go({ kind: 'plan', i: ev.i, c: ev.center }, 0.5);
      }
      var cx = ev.cand[2 * ev.center], cy = ev.cand[2 * ev.center + 1];
      if (slow) {
        if (ev.accepted) { sc.spark(cx, cy, '#B8F5A0', true); Sfx.ok(); } else { sc.cross(cx, cy); Sfx.no(); }
      } else if (mode === 'mid' && ev.accepted) sc.spark(cx, cy, '#FFF2A8');
      labFlash(ev.i, ev.type);
    }
    if (ev.newBest) setBest(sc, A.best, mode);
    if (mode === 'fast' || mode === 'mid') labEvent(ev, mode);
  }

  function setBest(sc, C, mode) {
    var K = C.length >> 1;
    if (sc.hives.length !== K) { sc.setHives(C, true); sc.hives.forEach(function (h) { h.sc = 0; }); return; }
    sc.setHives(E.reorder(C, E.matchOrder(sc.hiveTargets(), C, K)));
    if (mode === 'silent') return;
    if (G.t - G.lastPulse > 0.35) {
      G.lastPulse = G.t;
      sc.pulseHives();
      if (G.abcKind !== 'demo') Sfx.best();
    }
  }

  function flushSlow() {
    var s = G.slow;
    if (!s) return;
    if ((s.stage === 'fly' || s.stage === 'show') && s.ev.type !== 'init' && s.ev.type !== 'scout') { commitEvent(s.ev, 'silent'); checkBeesTarget(); }
    if (s.fx) { s.fx.res = s.ev.accepted ? 1 : -1; s.fx.tRes = s.fx.t; }
    G.slow = null;
    if (G.focus < 0 && G.abcScene) G.abcScene.focus = -1;
  }

  function skipToEnd() {
    var A = G.abc;
    if (A) {
      flushSlow();
      var ev;
      while (beesRunning() && (ev = A.step())) { commitEvent(ev, 'silent'); if (checkBeesTarget()) break; }
      if (!A.finished && !A.done) A.step();
    }
    if (G.robot && !G.robot.done) stepRobotTo(Infinity);
    if (A && !A.reported) onAbcDone();
  }

  function beesArrived() {
    var A = G.abc, sc = G.abcScene;
    sc.pulseHives();
    if (G.abcKind === 'race') {
      setTag('tagBees', 'hit', 'Hedefte · ' + f0(A.hitFE) + ' FE');
      burstOver(sc);
      Sfx.best();
      if (G.robot && !G.robot.done) coach('Arılar hedefte: ' + f0(A.hitFE) + ' FE.', 'Robot hâlâ arıyor.');
    } else if (G.abcKind === 'play') meter.flash();
  }

  function burstOver(sc) { var r = sc.rect; M.burst(r.x + r.w / 2, r.y + r.h * 0.4, 46); }

  function onAbcDone() {
    var A = G.abc;
    if (!A || A.reported) return;
    A.reported = true;
    if (A.bestF < G.ref) G.ref = A.bestF;
    if (G.abcKind === 'demo') { G.demoRestart = G.t + 2.6; return; }
    Sfx.buzz(0);
    if (G.abcKind === 'play') {
      setMode(G.mode, 'done');
      meter.set(E.honey(G.ref, A.bestF), A.finished ? 'Hedefe ' + f0(A.hitFE) + ' FE' : 'FE sınırı: ' + f0(A.fe));
      if (A.finished) coach('Arılar hedefe ulaştı.', f0(A.hitFE) + ' FE kullandılar.');
      else coach('FE sınırı doldu.', 'Arıların en iyi SSE değeri ' + fse(A.bestF) + '.');
      setActions([
        { label: 'Tekrar dene', icon: 'i-replay', onClick: function () { closeModal(); enterTry(G.player); } },
        { label: 'Sonucu göster', icon: 'i-next', cls: 'btn-primary', onClick: showPlayResult }
      ]);
      G.resultTimer = setTimeout(showPlayResult, 900);
    } else if (G.abcKind === 'race') {
      if (!A.finished) setTag('tagBees', 'limit', 'FE sınırı doldu');
      maybeFinishRace();
    }
  }

  /* ---- sonuç ekranı */
  function personHTML(cls, ico, name, algo, rank, big, unit, note) {
    return '<div class="pl ' + cls + '"><div class="who">' + icon(ico) + '<b>' + name + '</b>' + (algo ? '<small>' + algo + '</small>' : '') +
      (rank ? '<span class="grow"></span><span class="rank">' + rank + '</span>' : '') + '</div>' +
      '<div class="big">' + big + (unit ? '<small>' + unit + '</small>' : '') + '</div><p>' + note + '</p></div>';
  }

  function showPlayResult() {
    var A = G.abc;
    if (!A) return;
    var me = E.honey(G.ref, G.playerSSE), bees = E.honey(G.ref, A.bestF), st = ratingOf(me);
    var id = G.level.id;
    if (id !== 'free' && st > (store.stars[id] || 0)) { store.stars[id] = st; save(); updateLevelChip(); }
    var title = st === 3 ? (me >= 99.5 ? 'Optimumu buldun' : 'Optimuma çok yakın') : ['Tekrar dene', 'Geliştirilebilir', 'İyi bir yerleşim'][st];
    var msg = me >= 99.5 ? 'Senin yerleşimin arıların bulduğu kadar iyi.' :
      me >= bees - 0.5 ? 'Arılar kadar iyi bir yerleşim buldun.' :
        'Arıların bulduğu kovan yerleri çayırda duruyor. Kendi kovanlarını onlarınkine yaklaştırıp tekrar dene.';
    var isLast = G.li === LEVELS.length - 1 || G.li === 'free';
    var html = '<p class="kicker">' + G.level.name + ' · sonuç</p><h2>' + title + '</h2>' + cellsHTML(st, 'big') +
      '<div class="podium">' +
      personHTML(bees > me + 0.5 ? '' : 'win', 'i-hive', 'Senin yerleşimin', '', '', Math.round(me), 'bal', 'SSE ' + fse(G.playerSSE)) +
      personHTML(bees > me + 0.5 ? 'win' : '', 'i-bee', 'Arılar', 'ABC', '', Math.round(bees), 'bal',
        A.finished ? 'Hedefe ' + f0(A.hitFE) + ' FE’de ulaştı · SSE ' + fse(A.bestF) : 'FE sınırında durdu · SSE ' + fse(A.bestF)) +
      '</div><p class="msg">' + msg + '</p>' +
      '<div class="row">' +
      '<button class="btn" id="rAgain" type="button">' + icon('i-replay') + 'Tekrar dene</button>' +
      '<button class="btn" id="rRace" type="button">' + icon('i-robot') + 'k-means ile yarıştır</button>' +
      '<button class="btn btn-primary" id="rNext" type="button">' + (isLast ? 'Kendi verin' : 'Sonraki çayır') + icon('i-next') + '</button>' +
      '</div>';
    openModal(html);
    var cells = document.querySelectorAll('#modalCard .cells.big i');
    Array.prototype.forEach.call(cells, function (c, i) {
      c.style.animationDelay = (0.25 + i * 0.22) + 's';
      if (i < st) setTimeout(function () { Sfx.star(i); }, 250 + i * 220);
    });
    if (st === 3) setTimeout(function () { M.burst(innerWidth / 2, innerHeight * 0.3, 60); Sfx.win(); }, 900);
    $('rAgain').onclick = function () { Sfx.click(); closeModal(); enterTry(G.player); };
    $('rRace').onclick = function () { Sfx.click(); startRace(G.li); };
    $('rNext').onclick = function () { Sfx.click(); if (isLast) startFree(); else startPlay(G.li + 1); };
    $('rNext').focus();
  }

  /* ---- k-means ile yarış */
  function levelFor(li) { return li === 'free' ? G.freeLevel : LEVELS[li]; }

  function startRace(li) {
    closeModal(); stopRun();
    var L = levelFor(li);
    if (!L) { li = 1; L = LEVELS[1]; }
    G.li = li; G.level = L; G.K = L.K;
    G.P = L.make();
    setReference(G.P, G.K);
    var shape = L.iris ? 'iris' : 'daisy';
    var rob = new MW.Scene({ style: 'robot', shape: shape }), bees = new MW.Scene({ style: 'bee', shape: shape });
    rob.framed = bees.framed = true; rob.pad = bees.pad = 0.05;
    if (L.world) { rob.world = L.world; bees.world = L.world; }
    rob.setData(G.P, G.K, L.trap, G.t); bees.setData(G.P, G.K, L.trap, G.t);
    G.scenes = [rob, bees]; G.rob = rob; G.main = bees;
    G.params.maxFE = L.maxFE; syncParamsUI();
    setMode('race', 'setup');
    layout(true);
    updateLevelChip();
    G.raceStartC = null;
    setRobotStart(L.trap ? 'trap' : 'random', true);
    resetTags();
    coach('Robotun kovanlarını yerleştir.', 'Robot k-means, arılar ABC kullanır. İkisi aynı FE saatiyle ilerler; 100 bala ilk ulaşan kazanır.');
    raceSetupActions();
    labReset();
  }

  function fairLabel() { return 'Yeniden başlatma: ' + (G.fair ? 'açık' : 'kapalı'); }

  function raceSetupActions() {
    var L = G.level, acts = [];
    if (L.trap) acts.push({ label: 'Tuzak', icon: 'i-trap', onClick: function () { setRobotStart('trap'); } });
    acts.push({ label: 'Rastgele', icon: 'i-dice', onClick: function () { setRobotStart('random'); } });
    acts.push({
      label: fairLabel(), icon: 'i-replay', onClick: function (b) {
        G.fair = !G.fair; $('cFair').checked = G.fair;
        b.querySelector('span').textContent = fairLabel();
        toast(G.fair ? 'k-means takılınca k-means++ ile yeniden başlayacak (multi-start).' : 'k-means tek bir başlangıçla çalışacak.');
      }
    });
    acts.push({ label: 'Başlat', icon: 'i-flag', cls: 'btn-primary btn-lg attn', id: 'bGo', onClick: runRace });
    setActions(acts);
  }

  function setRobotStart(kind, silent) {
    var L = G.level, C;
    if (kind === 'trap' && L.trap) C = Float64Array.from(L.trap);
    else C = E.forgy(G.P, G.K, E.makeRng((Math.random() * 1e9) >>> 0));
    G.rob.setHives(C, !!silent);
    G.rob.bob = true;
    if (!silent) { Sfx.pop(); toast(kind === 'trap' ? 'Tuzak başlangıç: iki kovan aynı çiçek grubunda.' : 'Kovanlar rastgele çiçeklerden başlıyor.'); }
    updateTag('tagRobot', 0, E.honey(G.ref, E.sse(G.P, C, G.K)));
  }

  function runRace() {
    if (G.sub !== 'setup' && G.sub !== 'done') return;
    closeModal();
    clearTimeout(G.resultTimer);
    var start = G.raceStartC && G.sub === 'done' ? G.raceStartC : G.rob.hiveTargets();
    G.raceStartC = Float64Array.from(start);
    G.rob.setHives(start, true);
    G.rob.bob = false; G.rob.plans = [];
    setMode('race', 'running');
    resetTags();
    var maxFE = G.params.maxFE;
    if (!G.fair) {
      var km = E.kmeans(G.P, start, G.K, maxFE);
      G.robot = { kind: 'single', km: km, idx: 0, fe: 0, done: false, bestF: E.sse(G.P, start, G.K), curve: [] };
    } else {
      // ilk deneme verilen başlangıçtan; takılınca kalan bütçeyle k-means++ ile yeniden başlar
      var first = E.kmeans(G.P, start, G.K, maxFE), steps = [], fe = 0, best = Infinity, bestC = null;
      for (var q0 = 1; q0 < first.hist.length; q0++) {
        fe += 1;
        steps.push({ C: first.hist[q0], fe: fe, sse: E.sse(G.P, first.hist[q0], G.K) });
      }
      var mm = E.kmeansMulti(G.P, G.K, Math.max(0, maxFE - fe), (Math.random() * 1e9) >>> 0);
      mm.runs.forEach(function (run) {
        fe += 1;
        steps.push({ C: run.C0, fe: fe, sse: E.sse(G.P, run.C0, G.K), seed: true });
        for (var q = 1; q < run.res.hist.length; q++) {
          fe += 1;
          steps.push({ C: run.res.hist[q], fe: fe, sse: E.sse(G.P, run.res.hist[q], G.K) });
        }
      });
      steps.forEach(function (st) { if (st.sse < best) { best = st.sse; bestC = st.C; } st.best = best; st.bestC = bestC; });
      G.robot = { kind: 'multi', steps: steps, i: -1, fe: 0, done: false, bestF: E.sse(G.P, start, G.K), bestC: null, curve: [], runs: 1 };
      G.rob.initPlans(1);
    }
    startABC(G.main, G.P, G.K, G.params, 'race');
    coach('Yarış sürüyor.', G.fair ? 'Robot takılınca k-means++ ile yeniden başlıyor (multi-start).' : 'Robot tek bir başlangıçla çalışıyor. Hedef: 100 bal.');
    setActions([{ label: 'Sonuca atla', icon: 'i-next', onClick: skipToEnd }]);
  }

  function stepRobotTo(limitFE) {
    var R = G.robot;
    if (!R || R.done) return;
    if (R.kind === 'single') {
      while (!R.done && R.fe < limitFE) {
        R.idx++; R.fe = R.idx;
        var C = R.km.hist[R.idx];
        G.rob.setHives(C);
        R.bestF = E.sse(G.P, C, G.K);
        R.curve.push([R.fe, R.bestF]);
        if (limitFE !== Infinity) Sfx.tick();
        if (R.bestF <= G.target) robotDone('hit');
        else if (R.idx >= R.km.hist.length - 1) robotDone(R.km.fe >= G.params.maxFE ? 'limit' : 'stuck');
      }
      return;
    }
    var last = null, improved = false;
    while (!R.done && R.i + 1 < R.steps.length && R.steps[R.i + 1].fe <= limitFE) {
      R.i++; last = R.steps[R.i]; R.fe = last.fe;
      if (last.seed) R.runs++;
      if (last.best < R.bestF - 1e-9) { R.bestF = last.best; R.bestC = last.bestC; R.curve.push([R.fe, R.bestF]); improved = true; }
      if (R.bestF <= G.target) break;
    }
    if (last && limitFE !== Infinity) G.rob.setPlan(0, last.C, 'move');
    if (improved) showRobotBest(limitFE !== Infinity);
    if (!R.done && R.bestF <= G.target) robotDone('hit');
    else if (!R.done && R.i >= R.steps.length - 1) robotDone('limit');
  }

  function showRobotBest(animate) {
    var R = G.robot, cur = G.rob.hiveTargets();
    if (!R.bestC) return;
    if (cur.length === R.bestC.length) G.rob.setHives(E.reorder(R.bestC, E.matchOrder(cur, R.bestC, G.K)), !animate);
    else G.rob.setHives(R.bestC, true);
    if (animate) G.rob.pulseHives();
  }

  function robotDone(kind) {
    var R = G.robot;
    R.done = true; R.end = kind;
    if (R.kind === 'multi') { showRobotBest(true); G.rob.plans = []; }
    if (kind === 'hit') {
      R.hitFE = R.fe;
      setTag('tagRobot', 'hit', 'Hedefte · ' + f0(R.fe) + ' FE');
      burstOver(G.rob);
      Sfx.best();
      if (beesRunning()) coach('Robot hedefte: ' + f0(R.fe) + ' FE.', 'Arılar hâlâ arıyor.');
    } else if (kind === 'stuck') {
      setTag('tagRobot', 'stuck', 'Takıldı · ' + f0(R.fe) + ' FE');
      if (beesRunning()) coach('Robot takıldı.', 'k-means bir local minimum’a yakınsadı; bu başlangıçtan hedefe ulaşamaz.');
    } else setTag('tagRobot', 'limit', 'FE sınırı doldu');
    maybeFinishRace();
  }

  function maybeFinishRace() {
    var A = G.abc, R = G.robot;
    if (!R || !R.done || !A || !(A.done || A.finished) || G.sub === 'done' || G.mode !== 'race') return;
    if (!A.reported) return; // onAbcDone bu fonksiyonu yeniden çağırır
    setMode('race', 'done');
    Sfx.buzz(0);
    setActions([
      { label: 'Tekrar yarış', icon: 'i-flag', onClick: function () { runRace(); } },
      { label: 'Sonucu göster', icon: 'i-next', cls: 'btn-primary', onClick: showRaceResult }
    ]);
    G.resultTimer = setTimeout(showRaceResult, 900);
  }

  function raceOutcome() {
    var b = G.abc.hitFE, r = G.robot.hitFE;
    if (b && r) return b < r ? 'bees' : r < b ? 'robot' : 'tie';
    if (b) return 'bees';
    if (r) return 'robot';
    var d = G.robot.bestF - G.abc.bestF;
    if (Math.abs(d) <= 1e-3 * G.abc.bestF) return 'tie';
    return d > 0 ? 'bees' : 'robot';
  }

  function showRaceResult() {
    var R = G.robot, A = G.abc;
    if (!R || !A) return;
    var out = raceOutcome(), b = A.hitFE, r = R.hitFE, multi = R.kind === 'multi';
    var title = out === 'tie' ? 'Berabere' : out === 'bees' ? 'Kazanan: arılar (ABC)' : 'Kazanan: robot (k-means)';
    var msg;
    if (b && r) {
      if (out === 'tie') msg = 'İkisi de hedefe ' + f0(b) + ' FE’de ulaştı.';
      else if (out === 'robot') msg = (multi ? 'Takılınca yeniden başlayan k-means (k-means++)' : 'k-means') + ' hedefe ' + f0(r) + ' FE’de ulaştı; ABC’ye ' + f0(b) + ' FE gerekti. ' +
        (multi ? 'Bu kolay veride, eşit FE ile ölçülünce k-means daha hızlı. Mernik vd. (2015) karşılaştırmanın böyle, FE sayılarak yapılmasını önerir.' : 'k-means hızlıdır ama sonucu başlangıca bağlıdır; Tuzak başlangıcıyla dene.');
      else msg = 'ABC hedefe ' + f0(b) + ' FE’de ulaştı; k-means’e ' + f0(r) + ' FE gerekti.';
    } else if (b) {
      msg = R.end === 'stuck' ? 'k-means ' + f0(R.fe) + ' FE’de bir local minimum’a yakınsadı ve orada kaldı. ABC hedefe ' + f0(b) + ' FE’de ulaştı.' +
        (multi ? '' : ' Yeniden başlatmayı açarsan k-means takıldığında baştan dener; o zaman karşılaştırma adil olur.') :
        'k-means FE sınırı içinde hedefe ulaşamadı; ABC ' + f0(b) + ' FE’de ulaştı.';
    } else if (r) msg = 'k-means hedefe ' + f0(r) + ' FE’de ulaştı; ABC FE sınırı içinde ulaşamadı.';
    else msg = 'İki taraf da FE sınırı içinde hedefe ulaşamadı; daha düşük SSE ile bitiren önde sayılır.';
    var robNote = r ? 'Hedefe ulaştı · SSE ' + fse(R.bestF) : R.end === 'stuck' ? 'Takıldı: local minimum · ' + f0(R.fe) + ' FE · SSE ' + fse(R.bestF) : 'FE sınırında durdu · SSE ' + fse(R.bestF);
    if (multi) robNote += ' · ' + f0(R.runs) + ' başlangıç';
    var beeNote = b ? 'Hedefe ulaştı · SSE ' + fse(A.bestF) + ' · ' + A.scouts + ' scout' : 'FE sınırında durdu · SSE ' + fse(A.bestF);
    var rankB = out === 'tie' ? '1' : out === 'bees' ? '1' : '2', rankR = out === 'tie' ? '1' : out === 'robot' ? '1' : '2';
    var html = '<p class="kicker">Yarış sonucu · hedef: SSE ≤ ' + fse(G.target) + ' (bilinen en iyinin %1 yakını)</p><h2>' + title + '</h2>' +
      '<div class="podium">' +
      personHTML(out !== 'robot' ? 'win' : '', 'i-bee', 'Arılar', 'ABC', rankB, b ? f0(b) : '—', b ? 'FE' : '', beeNote) +
      personHTML(out !== 'bees' ? 'win' : '', 'i-robot', 'Robot', multi ? 'k-means, multi-start' : 'k-means', rankR, r ? f0(r) : '—', r ? 'FE' : '', robNote) +
      '</div><p class="msg">' + msg + '</p>' +
      '<div class="row">' +
      '<button class="btn" id="rRe" type="button">' + icon('i-flag') + 'Tekrar yarış</button>' +
      '<button class="btn" id="rFair" type="button">' + icon('i-replay') + (G.fair ? 'Yeniden başlatmayı kapat' : 'Yeniden başlatmayı aç') + '</button>' +
      '<button class="btn btn-primary" id="rBack" type="button">Çayıra dön' + icon('i-next') + '</button>' +
      '</div>';
    openModal(html);
    $('tagRobot').classList.toggle('win', out === 'robot');
    $('tagBees').classList.toggle('win', out === 'bees');
    if (out !== 'tie') Sfx.win();
    $('rRe').onclick = function () { Sfx.click(); runRace(); };
    $('rFair').onclick = function () { Sfx.click(); G.fair = !G.fair; $('cFair').checked = G.fair; runRace(); };
    $('rBack').onclick = function () { Sfx.click(); if (G.li === 'free') startPlayFree(); else startPlay(G.li); };
    $('rRe').focus();
  }

  function resetTags() {
    ['tagRobot', 'tagBees'].forEach(function (id) { $(id).classList.remove('win'); setTag(id, '', ''); updateTag(id, 0, 0); });
  }

  function setTag(id, state, text) {
    var el = $(id);
    el.classList.remove('st-hit', 'st-stuck', 'st-limit');
    if (state) el.classList.add('st-' + state);
    el.querySelector('[data-k="state"]').textContent = text;
  }

  function updateTag(id, fe, honey) {
    var el = $(id);
    el.querySelector('[data-k="fe"]').textContent = f0(fe);
    el.querySelector('[data-k="bar"]').style.width = clamp(honey, 0, 100) + '%';
    el.querySelector('[data-k="honey"]').textContent = 'bal ' + Math.round(honey);
  }

  /* ---- kendi verin */
  function startFree() {
    closeModal(); stopRun();
    var sc = new MW.Scene({ style: 'bee' });
    sc.world = { xmin: 0, xmax: 16, ymin: 0, ymax: 10 };
    G.free.flat = [];
    G.P = E.makePoints([]);
    sc.setData(G.P, G.free.K, null, G.t);
    G.scenes = [sc]; G.main = sc; G.rob = null;
    G.li = 'free'; G.level = { id: 'free', name: 'Kendi verin', K: G.free.K };
    setMode('free', 'draw');
    layout(true);
    updateLevelChip();
    coach('Çayıra dokunarak çiçek ekle.', 'Birbirinden ayrı birkaç grup oluştur; sonra kovan sayısını seçip Bitti’ye bas.');
    freeActions();
    labReset();
  }

  function freeActions() {
    var k = document.createElement('div');
    k.className = 'kpick panel';
    k.innerHTML = '<button class="btn btn-sm" type="button" aria-label="Bir kovan eksilt">−</button><b>' + icon('i-hive') + '<span>' + G.free.K + '</span></b><button class="btn btn-sm" type="button" aria-label="Bir kovan ekle">+</button>';
    var bs = k.querySelectorAll('button');
    bs[0].onclick = function () { Sfx.click(); G.free.K = Math.max(2, G.free.K - 1); k.querySelector('b span').textContent = G.free.K; };
    bs[1].onclick = function () { Sfx.click(); G.free.K = Math.min(6, G.free.K + 1); k.querySelector('b span').textContent = G.free.K; };
    setActions([
      { node: k },
      { label: 'Rastgele', icon: 'i-dice', onClick: randomMeadow },
      { label: 'Temizle', icon: 'i-broom', onClick: function () { G.free.flat = []; refreshFree(); } },
      { label: 'Bitti', icon: 'i-check', cls: 'btn-primary', onClick: freeDone }
    ]);
  }

  function plant(sx, sy, count, spread) {
    var sc = G.main, w = sc.world;
    if (!sc.contains(sx, sy)) return;
    var wx = sc.wx(sx), wy = sc.wy(sy);
    for (var i = 0; i < count && G.free.flat.length < 1000; i++) {
      var r = Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * (spread || 0.32), a = Math.random() * Math.PI * 2;
      G.free.flat.push(clamp(wx + Math.cos(a) * r, w.xmin, w.xmax), clamp(wy + Math.sin(a) * r, w.ymin, w.ymax));
    }
    refreshFree();
  }

  function refreshFree() {
    G.P = E.makePoints(G.free.flat);
    if (G.free.flat.length) G.main.appendData(G.P, G.t); else G.main.setData(G.P, G.free.K, null, G.t);
    G.main.K = G.free.K;
  }

  function randomMeadow() {
    var r = E.makeRng((Math.random() * 1e9) >>> 0), K = 3 + r.int(3), spec = [], guard = 0;
    while (spec.length < K && guard++ < 500) { // gruplar birbirinden ayrık dursun
      var c = { x: 2 + r() * 12, y: 1.8 + r() * 6.4, sd: 0.4 + r() * 0.5, n: 20 + r.int(30) };
      if (spec.every(function (o) { return Math.hypot(o.x - c.x, o.y - c.y) > 3.6; })) spec.push(c);
    }
    K = spec.length;
    var P = E.blobs(spec, r.int(1e9)), flat = [];
    for (var i = 0; i < P.n; i++) flat.push(clamp(P.x[i], 0, 16), clamp(P.y[i], 0, 10));
    G.free.flat = flat;
    G.free.K = K;
    G.main.setData(E.makePoints([]), K, null, G.t);
    refreshFree();
    freeActions();
    Sfx.pop();
  }

  function freeDone() {
    var n = G.free.flat.length / 2, K = G.free.K;
    if (n < Math.max(12, K * 4)) { toast('Biraz daha çiçek ekle.'); return; }
    var flat = G.free.flat.slice(), world = G.main.world;
    G.freeLevel = {
      id: 'free', name: 'Kendi verin', K: K, maxFE: Math.max(3000, 2000 * K), trap: null, world: world,
      make: function () { return E.makePoints(flat); }
    };
    startPlayFree();
  }

  function startPlayFree() {
    closeModal(); stopRun();
    var L = G.freeLevel;
    G.li = 'free'; G.level = L; G.K = L.K;
    G.P = L.make();
    setReference(G.P, G.K);
    var sc = G.main && G.main.world && G.mode === 'free' ? G.main : new MW.Scene({ style: 'bee' });
    if (sc !== G.main) { sc.world = L.world; sc.setData(G.P, G.K, null, G.t); }
    sc.K = G.K;
    G.scenes = [sc]; G.main = sc; G.rob = null;
    G.params.maxFE = L.maxFE; syncParamsUI();
    setMode('free', 'try');
    layout(true);
    updateLevelChip();
    enterTry(null);
  }

  /* ------------------------------------------------------------------ el ipucu */
  function showHand() {
    if (store.dragged || G.sub !== 'try' || !G.main || !G.main.hives.length || !G.refC) return;
    var sc = G.main, h = sc.hives[0], best = 0, bd = Infinity;
    for (var k = 0; k < G.K; k++) {
      var d = Math.hypot(G.refC[2 * k] - h.x, G.refC[2 * k + 1] - h.y);
      if (d < bd) { bd = d; best = k; }
    }
    var el = $('hand');
    el.style.setProperty('--x0', (sc.sx(h.x) - 24) + 'px'); el.style.setProperty('--y0', (sc.sy(h.y) - 8) + 'px');
    el.style.setProperty('--x1', (sc.sx(G.refC[2 * best]) - 24) + 'px'); el.style.setProperty('--y1', (sc.sy(G.refC[2 * best + 1]) - 8) + 'px');
    el.classList.add('show');
  }
  function hideHand() { $('hand').classList.remove('show'); }

  /* ------------------------------------------------------------------ pencereler */
  var lastFocus = null;
  function openModal(html) {
    lastFocus = document.activeElement;
    $('modalCard').innerHTML = html;
    $('modal').hidden = false;
  }
  function closeModal() {
    if ($('modal').hidden) return;
    $('modal').hidden = true; $('modalCard').innerHTML = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function showHow() {
    var row = function (ico, t, s) { return '<div class="hc">' + icon(ico) + '<div><b>' + t + '</b><span>' + s + '</span></div></div>'; };
    var html = '<p class="kicker">Nasıl çalışır</p><h2>Çayır, kovanlar ve bal</h2><div class="howto">' +
      row('i-flower', 'Çiçekler', 'Her çiçek bir veri noktası. Aynı renkteki çiçekler aynı kovana polen taşır.') +
      row('i-hive', 'Kovanlar', 'Kovanlar küme merkezleri. Sürükleyip çiçek gruplarının ortasına yerleştir.') +
      row('i-gauge', 'Bal', 'Arılar ne kadar az uçarsa o kadar çok bal yapar. Toplam karesel uçuş yolu kümelemedeki SSE’dir; 100 bal, bilinen en iyi çözüm demektir.') +
      row('i-bee', 'Arılar (ABC)', 'Employed bee kendi planını biraz değiştirir, onlooker bee iyi planlara gider, scout bee tükenen planı bırakıp yenisini arar.') +
      row('i-robot', 'Robot (k-means)', 'Her adımda kovanları kendi çiçeklerinin ortasına taşır. Hızlıdır ama kötü başlarsa takılır: local minimum.') +
      row('i-flag', 'Yarış kuralı', 'İki taraf aynı FE saatiyle ilerler. 100 bala daha az FE ile ulaşan kazanır; FE sınırı yalnızca süre sınırıdır.') +
      '</div><div class="row"><button class="btn btn-primary" id="hOk" type="button">' + icon('i-check') + 'Anladım</button></div>';
    openModal(html);
    $('hOk').onclick = function () { Sfx.click(); closeModal(); };
    $('hOk').focus();
  }

  /* ------------------------------------------------------------------ bilim masası */
  var LAB = { lines: [], flash: [], kind: [], pick: -1, lastDraw: 0, lastEv: null };

  function labReset() {
    LAB.lines = []; LAB.flash = []; LAB.kind = []; LAB.pick = -1; LAB.lastEv = null;
    $('narr').innerHTML = '<p>' + (G.mode === 'race' ? 'Yarış başlayınca arıların her fitness evaluation’ı (FE) burada yazılır.' : 'Arıları çağırınca her fitness evaluation (FE) burada yazılır.') + '</p>';
    setPhase('');
  }

  function labFlash(i, kind) { LAB.flash[i] = 1; LAB.kind[i] = kind; if (kind === 'onlooker') LAB.pick = i; }

  function describe(ev) {
    var A = G.abc;
    if (ev.type === 'init') return '<b>Initialization</b>: kaynak ' + (ev.i + 1) + ' rastgele kuruldu. SSE = ' + fse(ev.fNew) + '.' + (ev.newBest ? ' <b class="ok">Şimdilik en iyisi.</b>' : '');
    if (ev.type === 'scout') return '<b class="sc">Scout bee</b>: kaynak ' + (ev.i + 1) + ', ' + ev.trialBefore + ' denemedir iyileşmiyordu (limit = ' + A.limit + '). Terk edildi, yerine rastgele kaynak geldi: SSE = ' + fse(ev.fNew) + '.' + (ev.newBest ? ' <b class="ok">Yeni en iyi.</b>' : '');
    var who = ev.type === 'employed' ? '<b>Employed bee ' + (ev.i + 1) + '</b>: kaynak ' + (ev.i + 1) :
      '<b>Onlooker bee ' + (ev.bee + 1) + '</b>: roulette wheel ile kaynak ' + (ev.i + 1) + ' seçildi (p = ' + f3(ev.p) + ')';
    return who + ', kovan ' + (ev.center + 1) + ', ' + (ev.axis ? 'y' : 'x') + ' koordinatı (partner: kaynak ' + (ev.k + 1) + ', φ = ' + f2(ev.phi) + '). SSE ' +
      fse(ev.fOld) + ' → ' + fse(ev.fNew) + ': ' +
      (ev.accepted ? '<b class="ok">kabul</b> (greedy selection), trial = 0.' : '<b class="no">ret</b>, trial = ' + ev.trial + '.') +
      (ev.newBest ? ' <b class="ok">Yeni en iyi.</b>' : '');
  }

  function labEvent(ev, mode) {
    if (G.abcKind === 'demo') return;
    LAB.lastEv = ev;
    if (mode === 'slow' || mode === 'mid') {
      LAB.lines.unshift(describe(ev));
      if (LAB.lines.length > 4) LAB.lines.length = 4;
      if (G.labOpen) renderNarr();
      setPhase(ev.type);
    }
  }

  function renderNarr() {
    if (!LAB.lines.length) return;
    $('narr').innerHTML = LAB.lines.map(function (l, i) { return '<p class="' + (i ? 'old' : '') + '">' + l + '</p>'; }).join('');
  }

  var curPhase = null;
  function setPhase(ph) {
    if (ph === curPhase) return;
    curPhase = ph;
    Array.prototype.forEach.call(document.querySelectorAll('#phases span'), function (s) { s.classList.toggle('on', s.getAttribute('data-ph') === ph); });
  }

  function fitCanvas(cv) {
    var dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || 360, hh = Math.round(w * (cv._ratio || (cv._ratio = cv.height / cv.width)));
    if (cv._w !== w || cv._dpr !== dpr) {
      cv._w = w; cv._dpr = dpr; cv._h = hh;
      cv.width = Math.round(w * dpr); cv.height = Math.round(hh * dpr);
      cv.style.height = hh + 'px';
    }
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, cv._h);
    return { g: g, w: w, h: cv._h };
  }

  function labTick(dt) {
    for (var i = 0; i < LAB.flash.length; i++) if (LAB.flash[i] > 0) LAB.flash[i] = Math.max(0, LAB.flash[i] - dt * 2.2);
    if (!G.labOpen) return;
    LAB.lastDraw += dt;
    if (LAB.lastDraw < 1 / 20) return;
    LAB.lastDraw = 0;
    var A = G.abc && G.abcKind !== 'demo' ? G.abc : null;
    $('stCycle').textContent = A ? f0(A.cycle) : '0';
    $('stFE').textContent = A ? f0(A.fe) : '0';
    $('stBest').textContent = A && A.bestF < Infinity ? fse(A.bestF) : '–';
    $('stScout').textContent = A ? f0(A.scouts) : '0';
    var max = A ? A.maxFE : G.params.maxFE;
    $('feFill').style.width = (A ? 100 * A.fe / A.maxFE : 0) + '%';
    $('feTxt').textContent = (A && A.finished ? 'hedefte · ' : '') + f0(A ? A.fe : 0) + ' / ' + f0(max) + ' FE';
    $('snLbl').textContent = A ? A.SN : G.params.SN;
    if (A && (G.speed === 'fast' || G.speed === 'auto') && LAB.lastEv && !G.slow) {
      LAB.lines = [describe(LAB.lastEv)];
      renderNarr();
      setPhase(A.done || A.finished ? '' : LAB.lastEv.type);
    }
    if (A && (A.done || A.finished)) setPhase('');
    drawComb(A); drawWheel(A); drawChart(A);
  }

  var combCells = [];
  function drawComb(A) {
    var c = fitCanvas($('cvComb')), g = c.g, W = c.w, H = c.h;
    combCells = [];
    if (!A || !A.foods[0]) {
      g.fillStyle = '#8A8478'; g.font = '500 13px "Libre Franklin", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Arılar çalışınca petekler dolar.', W / 2, H / 2);
      return;
    }
    var SN = A.SN, cols = SN <= 10 ? 5 : SN <= 21 ? 7 : 10, rows = Math.ceil(SN / cols);
    var r = Math.min(W / (cols * 1.78 + 1.1), H / (rows * 1.56 + 0.7)), ox = (W - (cols * 1.73 * r + 0.87 * r)) / 2 + 0.87 * r, oy = (H - (rows - 1) * 1.5 * r) / 2;
    var bestI = 0, i;
    for (i = 1; i < SN; i++) if (A.fv[i] < A.fv[bestI]) bestI = i;
    for (i = 0; i < SN; i++) {
      var row = Math.floor(i / cols), col = i % cols;
      var x = ox + col * 1.73 * r + (row % 2 ? 0.87 * r : 0), y = oy + row * 1.5 * r, rr = r * 0.9;
      combCells.push([x, y, rr]);
      if (!A.foods[i]) continue;
      var level = clamp(A.bestF / A.fv[i], 0, 1), fl = LAB.flash[i] || 0;
      if (fl > 0) {
        var kc = LAB.kind[i] === 'scout' ? '180,35,44' : LAB.kind[i] === 'onlooker' ? '34,87,159' : '242,176,30';
        g.fillStyle = 'rgba(' + kc + ',' + (0.35 * fl) + ')';
        g.beginPath(); MW.hexPath(g, x, y, rr * 1.3, Math.PI / 6); g.fill();
      }
      g.save();
      g.beginPath(); MW.hexPath(g, x, y, rr, Math.PI / 6);
      g.fillStyle = '#F3F0E8'; g.fill();
      g.clip();
      g.fillStyle = '#FFD25E';
      g.fillRect(x - rr, y + rr - 2 * rr * level, 2 * rr, 2 * rr * level);
      g.restore();
      g.beginPath(); MW.hexPath(g, x, y, rr, Math.PI / 6);
      g.strokeStyle = G.focus === i ? '#22579F' : '#121212'; g.lineWidth = G.focus === i ? 2.5 : 1; g.stroke();
      var tf = clamp(A.trial[i] / A.limit, 0, 1);
      if (tf > 0) {
        g.strokeStyle = tf > 0.8 ? '#B4232C' : tf > 0.5 ? '#C77700' : '#2E7D4F'; g.lineWidth = 2.5; g.lineCap = 'round';
        g.beginPath(); g.arc(x, y, rr * 1.12, -Math.PI / 2, -Math.PI / 2 + tf * Math.PI * 2); g.stroke();
      }
      g.fillStyle = '#121212';
      g.font = '600 ' + Math.round(rr * 0.55) + 'px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(i + 1, x, y + 1);
      if (i === bestI) { g.fillStyle = '#121212'; g.beginPath(); g.arc(x + rr * 0.7, y - rr * 0.72, 3, 0, Math.PI * 2); g.fill(); }
    }
  }

  function drawWheel(A) {
    var c = fitCanvas($('cvWheel')), g = c.g, W = c.w, H = c.h, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 10;
    if (!A || !A.foods[A.SN - 1]) {
      g.strokeStyle = '#E9E4D8'; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, R - 10, 0, Math.PI * 2); g.stroke();
      return;
    }
    var a0 = -Math.PI / 2;
    for (var i = 0; i < A.SN; i++) {
      var a1 = a0 + A.prob[i] * Math.PI * 2, mid = (a0 + a1) / 2, pick = i === LAB.pick, off = pick ? 5 : 0;
      g.beginPath();
      g.moveTo(cx + Math.cos(mid) * off, cy + Math.sin(mid) * off);
      g.arc(cx + Math.cos(mid) * off, cy + Math.sin(mid) * off, R, a0, a1);
      g.closePath();
      g.fillStyle = pick ? '#22579F' : (i % 2 ? '#FFD25E' : '#FFE9A8');
      g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
      if (A.prob[i] > 0.07) {
        g.fillStyle = pick ? '#fff' : '#121212'; g.font = '600 10.5px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(i + 1, cx + Math.cos(mid) * (R * 0.74 + off), cy + Math.sin(mid) * (R * 0.74 + off));
      }
      a0 = a1;
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, R * 0.42, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#57534B'; g.font = '600 11.5px "Libre Franklin", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(LAB.pick >= 0 ? 'kaynak ' + (LAB.pick + 1) : 'p_i', cx, cy);
  }

  function drawChart(A) {
    var c = fitCanvas($('cvChart')), g = c.g, W = c.w, H = c.h, L = 46, Rm = 12, T = 12, B = 26;
    var maxFE = A ? A.maxFE : G.params.maxFE, series = [], R = G.robot;
    var now = Math.max(1, G.clock || (A ? A.fe : 1));
    if (A && A.curve.length) series.push({ pts: A.curve, end: A.finished ? A.hitFE : Math.max(A.fe, 1), col: '#C77700', w: 2.6, hit: A.hitFE });
    if (R && R.curve.length) series.push({ pts: R.curve, end: R.done ? (R.hitFE || Math.max(R.fe, now)) : R.fe, col: '#22579F', w: 2.2, hit: R.hitFE });
    var tgt = isFinite(G.target) && G.target > 0 ? G.target : 1;
    var ymin = tgt / TARGET, ymax = ymin * 2;
    series.forEach(function (s) { s.pts.forEach(function (p) { ymax = Math.max(ymax, p[1]); ymin = Math.min(ymin, p[1]); }); });
    ymin = Math.max(ymin * 0.92, 1e-6); ymax = Math.max(ymax * 1.05, ymin * 1.5);
    var lx1 = Math.log10(Math.max(10, maxFE)), ly0 = Math.log10(ymin), ly1 = Math.log10(ymax);
    function X(fe) { return L + (W - L - Rm) * Math.log10(Math.max(1, fe)) / lx1; }
    function Y(v) { return T + (H - T - B) * (1 - (Math.log10(v) - ly0) / (ly1 - ly0)); }
    g.strokeStyle = '#ECE8DE'; g.lineWidth = 1; g.fillStyle = '#8A8478'; g.font = '500 10px "JetBrains Mono", monospace';
    g.textAlign = 'center'; g.textBaseline = 'top';
    [1, 10, 100, 1000, 10000].forEach(function (v) {
      if (v > maxFE) return;
      var x = X(v); g.beginPath(); g.moveTo(x, T); g.lineTo(x, H - B); g.stroke(); g.fillText(f0(v), x, H - B + 5);
    });
    g.textAlign = 'right'; g.textBaseline = 'middle';
    niceLogTicks(ymin, ymax).forEach(function (v) { var y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(W - Rm, y); g.stroke(); g.fillText(f0(v), L - 6, y); });
    g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText('FE', W - Rm, H - B - 2);
    if (isFinite(G.target)) {
      g.setLineDash([5, 4]); g.strokeStyle = '#121212'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(L, Y(tgt)); g.lineTo(W - Rm, Y(tgt)); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#121212'; g.textAlign = 'left'; g.textBaseline = 'bottom'; g.font = '600 10px "Libre Franklin", sans-serif';
      g.fillText('hedef', L + 4, Y(tgt) - 2);
    }
    series.forEach(function (s) {
      g.strokeStyle = s.col; g.lineWidth = s.w; g.lineJoin = 'round';
      g.beginPath();
      for (var i = 0; i < s.pts.length; i++) {
        var x = X(s.pts[i][0]), y = Y(s.pts[i][1]);
        if (i === 0) g.moveTo(x, y); else { g.lineTo(x, Y(s.pts[i - 1][1])); g.lineTo(x, y); }
      }
      g.lineTo(X(Math.max(s.end, s.pts[s.pts.length - 1][0])), Y(s.pts[s.pts.length - 1][1]));
      g.stroke();
      if (s.hit) {
        g.fillStyle = s.col; g.strokeStyle = '#fff'; g.lineWidth = 2;
        g.beginPath(); g.arc(X(s.hit), Y(Math.min(s.pts[s.pts.length - 1][1], tgt)), 5, 0, Math.PI * 2); g.fill(); g.stroke();
      }
    });
    g.textAlign = 'left'; g.textBaseline = 'top'; g.font = '600 10.5px "Libre Franklin", sans-serif';
    if (!series.length) {
      g.fillStyle = '#8A8478'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '500 13px "Libre Franklin", sans-serif';
      g.fillText('Henüz veri yok', (L + W) / 2, H / 2 - 6);
    } else {
      g.fillStyle = '#C77700'; g.fillText('ABC', W - Rm - 70, T + 2);
      if (R && R.curve.length) { g.fillStyle = '#22579F'; g.fillText('k-means', W - Rm - 40, T + 2); }
    }
  }

  function niceLogTicks(a, b) {
    var out = [], e0 = Math.floor(Math.log10(a)), e1 = Math.ceil(Math.log10(b));
    for (var e = e0; e <= e1; e++) [1, 2, 5].forEach(function (m) { var v = m * Math.pow(10, e); if (v >= a && v <= b) out.push(v); });
    if (out.length > 5) out = out.filter(function (v, i) { return i % 2 === 0; });
    return out;
  }

  $('cvComb').addEventListener('click', function (e) {
    var rect = this.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
    for (var i = 0; i < combCells.length; i++) {
      var c = combCells[i];
      if (Math.hypot(x - c[0], y - c[1]) < c[2]) { focusPlan(G.focus === i ? -1 : i); return; }
    }
    focusPlan(-1);
  });

  function focusPlan(i) {
    G.focus = i;
    if (G.abcScene) G.abcScene.focus = i;
    if (i >= 0) toast('Kaynak ' + (i + 1) + ' çayırda öne çıktı.');
  }

  function toggleLab(open) {
    G.labOpen = open === undefined ? !G.labOpen : open;
    body.classList.toggle('lab-open', G.labOpen);
    $('bLab').setAttribute('aria-pressed', String(G.labOpen));
    store.lab = G.labOpen; save();
    setTimeout(function () { layout(false); }, 0);
    LAB.lastDraw = 1;
    if (G.labOpen) renderNarr();
  }

  function setSpeed(sp) {
    if (sp !== 'slow' && sp !== 'step') flushSlow();
    G.speed = sp;
    Array.prototype.forEach.call(document.querySelectorAll('#speedSeg button'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-sp') === sp)); });
    tuneSpeed();
    if (G.abcScene && G.focus < 0 && sp !== 'slow' && sp !== 'step') G.abcScene.focus = -1;
  }

  function syncParamsUI() {
    $('rSN').value = G.params.SN; $('oSN').textContent = G.params.SN;
    $('rLim').value = G.params.limit; $('oLim').textContent = G.params.limit;
    $('rFE').value = G.params.maxFE; $('oFE').textContent = f0(G.params.maxFE);
    $('cFair').checked = G.fair;
  }

  function applyParams() {
    G.params.SN = +$('rSN').value; G.params.limit = +$('rLim').value; G.params.maxFE = +$('rFE').value;
    G.fair = $('cFair').checked;
    closeModal();
    if (G.mode === 'race' && G.sub === 'setup') { raceSetupActions(); toast('Ayarlar kaydedildi.'); return; }
    if (G.mode === 'race') { runRace(); return; }
    if ((G.mode === 'play' || G.mode === 'free') && (G.sub === 'bees' || G.sub === 'done')) { rerunBees(); return; }
    toast('Ayarlar kaydedildi. Bir sonraki çalıştırmada kullanılacak.');
  }

  /* ------------------------------------------------------------------ giriş (fare, dokunma, klavye) */
  canvas.addEventListener('pointerdown', function (e) {
    var x = e.clientX, y = e.clientY, k;
    if ((G.mode === 'play' || G.mode === 'free') && G.sub === 'try') {
      k = G.main.hitHive(x, y);
      if (k >= 0) startDrag(G.main, k, e);
    } else if (G.mode === 'race' && G.sub === 'setup') {
      k = G.rob.hitHive(x, y);
      if (k >= 0) startDrag(G.rob, k, e);
    } else if (G.mode === 'free' && G.sub === 'draw') {
      if (G.main.contains(x, y)) {
        plant(x, y, 7);
        G.paint = { x: x, y: y };
        canvas.setPointerCapture(e.pointerId);
        if (G.free.flat.length === 14) coach('Güzel. Birkaç grup daha ekle.', 'Gruplar birbirinden uzak olursa kümeler daha net olur.');
      }
    } else if (G.abcScene && G.abcScene.plans.length && G.labOpen) {
      var sc = G.abcScene, bi = -1, bd = 18 * 18;
      sc.plans.forEach(function (p, i) {
        if (!p.alive) return;
        for (var c = 0; c < G.K; c++) {
          var d = Math.pow(sc.sx(p.c[2 * c]) - x, 2) + Math.pow(sc.sy(p.c[2 * c + 1]) - y, 2);
          if (d < bd) { bd = d; bi = i; }
        }
      });
      if (bi >= 0) focusPlan(G.focus === bi ? -1 : bi);
    }
  });

  function startDrag(sc, k, e) {
    var h = sc.hives[k];
    G.drag = { sc: sc, k: k, ox: sc.wx(e.clientX) - h.tx, oy: sc.wy(e.clientY) - h.ty };
    h.drag = true;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
    Sfx.pop();
    hideHand();
    if (!store.dragged) { store.dragged = true; save(); }
  }

  canvas.addEventListener('pointermove', function (e) {
    var x = e.clientX, y = e.clientY;
    if (G.drag) {
      var d = G.drag, sc = d.sc, r = sc.rect, h = sc.hives[d.k];
      x = clamp(x, r.x + 12, r.x + r.w - 12); y = clamp(y, r.y + 16, r.y + r.h - 12);
      h.tx = sc.wx(x) - d.ox; h.ty = sc.wy(y) - d.oy;
      if (sc === G.main && G.sub === 'try') { G.player = sc.hiveTargets(); updatePlayerHoney(false); }
      else if (sc === G.rob) updateTag('tagRobot', 0, E.honey(G.ref, E.sse(G.P, sc.hiveTargets(), G.K)));
      return;
    }
    if (G.paint) {
      if (Math.hypot(x - G.paint.x, y - G.paint.y) > 16) { plant(x, y, 2, 0.22); G.paint.x = x; G.paint.y = y; }
      return;
    }
    var hover = false;
    if ((G.mode === 'play' || G.mode === 'free') && G.sub === 'try' && G.main) hover = G.main.hitHive(x, y) >= 0;
    else if (G.mode === 'race' && G.sub === 'setup' && G.rob) hover = G.rob.hitHive(x, y) >= 0;
    canvas.style.cursor = hover ? 'grab' : (G.mode === 'free' && G.sub === 'draw' ? 'crosshair' : '');
  });

  function endPointer() {
    if (G.drag) {
      var d = G.drag, h = d.sc.hives[d.k];
      if (h) h.drag = false;
      G.drag = null;
      canvas.style.cursor = '';
      Sfx.drop();
      if (d.sc === G.main && G.sub === 'try') updatePlayerHoney(false);
    }
    G.paint = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  document.addEventListener('keydown', function (e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Escape') { if (!$('modal').hidden) closeModal(); else if (G.labOpen) toggleLab(false); return; }
    if (!$('modal').hidden) return;
    if (e.key === ' ' || e.key === 'Enter') {
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      e.preventDefault();
      if ((G.mode === 'play' || G.mode === 'free') && G.sub === 'try') callBees();
      else if (G.mode === 'race' && G.sub === 'setup') runRace();
      else if (G.mode === 'home') goLevels();
    } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowRight') {
      if (beesRunning()) { if (G.speed !== 'step') setSpeed('step'); G.stepReq = true; }
    } else if (e.key === 'b' || e.key === 'B') toggleLab();
  });

  /* ------------------------------------------------------------------ düğmeler */
  $('bPlay').onclick = function () { Sfx.click(); goLevels(); };
  $('bRace').onclick = function () { Sfx.click(); startRace(1); };
  $('bFree').onclick = function () { Sfx.click(); startFree(); };
  $('bHow').onclick = function () { Sfx.click(); showHow(); };
  $('bHelp').onclick = function () { Sfx.click(); showHow(); };
  $('bHome').onclick = function () { Sfx.click(); goHome(); };
  $('bLevel').onclick = function () { Sfx.click(); goLevels(); };
  $('bLevelsClose').onclick = function () { Sfx.click(); setMode('home'); layout(false); };
  $('bLab').onclick = function () { Sfx.click(); toggleLab(); };
  $('bLabClose').onclick = function () { toggleLab(false); };
  $('bStep').onclick = function () {
    if (!beesRunning()) { toast('Önce arıları çağır.'); return; }
    if (G.speed !== 'step') setSpeed('step');
    G.stepReq = true;
  };
  Array.prototype.forEach.call(document.querySelectorAll('#speedSeg button'), function (b) {
    b.onclick = function () { Sfx.click(); setSpeed(b.getAttribute('data-sp')); };
  });
  $('rSN').oninput = function () { $('oSN').textContent = this.value; };
  $('rLim').oninput = function () { $('oLim').textContent = this.value; };
  $('rFE').oninput = function () { $('oFE').textContent = f0(+this.value); };
  $('cFair').onchange = function () { G.fair = this.checked; if (G.mode === 'race' && G.sub === 'setup') raceSetupActions(); };
  $('bApply').onclick = function () { Sfx.click(); applyParams(); };
  $('modal').addEventListener('click', function (e) { if (e.target === this) closeModal(); });

  function syncSoundUI() {
    $('bSound').setAttribute('aria-pressed', String(Sfx.on));
    $('bSound').querySelector('use').setAttribute('href', Sfx.on ? '#i-sound' : '#i-mute');
    $('bVoice').setAttribute('aria-pressed', String(Sfx.voice));
  }
  $('bSound').onclick = function () { Sfx.setOn(!Sfx.on); store.sound = Sfx.on; save(); syncSoundUI(); Sfx.click(); };
  $('bVoice').onclick = function () {
    if (!Sfx.voice && !Sfx.canSpeak()) { toast('Bu tarayıcıda Türkçe ses bulunamadı.'); return; }
    Sfx.voice = !Sfx.voice; store.voice = Sfx.voice; save(); syncSoundUI();
    if (Sfx.voice) { toast('Sesli anlatım açık.'); Sfx.say(coachText.textContent); }
    else if (window.speechSynthesis) window.speechSynthesis.cancel();
  };
  syncSoundUI();

  /* ------------------------------------------------------------------ döngü */
  var last = performance.now(), hudAcc = 0;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tick(dt);
    requestAnimationFrame(frame);
  }

  function tick(dt) {
    G.t += dt;
    drive(dt);
    if (G.demoRestart && G.t > G.demoRestart && G.mode !== 'play' && G.mode !== 'race' && G.mode !== 'free') {
      G.demoRestart = 0;
      homeDemo(G.main);
    }
    for (var i = 0; i < G.scenes.length; i++) G.scenes[i].update(dt, G.t);
    M.draw(G.scenes, G.t, dt);
    hudAcc += dt;
    if (hudAcc > 1 / 12) { hudAcc = 0; hudTick(); }
    labTick(dt);
  }

  function hudTick() {
    var A = G.abc, running = beesRunning() && G.abcKind !== 'demo';
    Sfx.buzz(running ? 1 : 0);
    if (!A || G.abcKind === 'demo') return;
    var h = A.bestF < Infinity ? E.honey(G.ref, A.bestF) : 0;
    if (G.abcKind === 'play' && G.sub === 'bees') meter.set(h, 'FE ' + f0(A.fe));
    if (G.mode === 'race') {
      updateTag('tagBees', A.fe, h);
      if (G.robot) updateTag('tagRobot', G.robot.fe, E.honey(G.ref, G.robot.bestF));
    }
  }

  window.addEventListener('resize', function () { M.resize(); layout(true); LAB.lastDraw = 1; });

  /* ------------------------------------------------------------------ başlat */
  M.init(canvas);
  setSpeed('auto');
  syncParamsUI();
  goHome();
  if (store.lab && innerWidth > 980) toggleLab(true);
  requestAnimationFrame(frame);

  // sunum ve ekran görüntüsü için: ?seviye=2, ?yaris=2, ?serbest, ?bilim, ?arilar, ?ileri=3
  var q = new URLSearchParams(location.search);
  if (q.has('ileri')) body.classList.add('snap');
  if (q.has('seviye')) startPlay(clamp((+q.get('seviye') || 1) - 1, 0, LEVELS.length - 1));
  else if (q.has('yaris')) startRace(clamp((+q.get('yaris') || 2) - 1, 0, LEVELS.length - 1));
  else if (q.has('serbest')) startFree();
  else if (q.has('cayirlar')) goLevels();
  if (q.has('bilim')) toggleLab(true);
  if (q.has('adil')) { G.fair = true; $('cFair').checked = true; if (G.mode === 'race') raceSetupActions(); }
  if (q.has('arilar') && G.sub === 'try') callBees();
  if (q.has('basla') && G.mode === 'race') runRace();
  if (q.has('ileri')) advance(Math.min(30, +q.get('ileri') || 3));
  tick(0);

  // test kapısı: arka planda çalışan sekmede zamanı elle ilerletmek için
  function advance(sec) { for (var i = 0, n = Math.round(sec * 60); i < n; i++) tick(1 / 60); }
  window.__ari = {
    G: G, advance: advance, runRace: runRace, startPlay: startPlay, startRace: startRace, callBees: callBees,
    skipToEnd: skipToEnd, setSpeed: setSpeed, toggleLab: toggleLab, startFree: startFree, raceOutcome: raceOutcome
  };
}());
