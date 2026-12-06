/* Arı Kolonisi: oyun akışı, arayüz ve bilim masası. */
(function () {
  'use strict';
  var E = window.Engine, LEVELS = window.LEVELS, MW = window.Meadow, M = MW.M, Sfx = window.Sfx;
  var body = document.body, canvas = document.getElementById('meadow');
  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function starsOf(h) { return Engine.stars(Math.round(h)); } // ekranda görülen (yuvarlanmış) bal ile tutarlı
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }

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
  function f1(v) { return NF1.format(v); }
  function f2(v) { return NF2.format(v); }
  function f3(v) { return NF3.format(v); }
  function fse(v) { return v >= 100 ? f1(v) : f2(v); }

  /* ------------------------------------------------------------------ maskot ve küçük parçalar */
  var VIZIK = '<svg class="vizik" viewBox="0 0 160 150" aria-hidden="true">' +
    '<g class="wl"><ellipse cx="46" cy="46" rx="30" ry="19" transform="rotate(-28 46 46)" fill="#EAF8FF" fill-opacity=".92" stroke="#86ABC0" stroke-width="3.5"/></g>' +
    '<g class="wr"><ellipse cx="114" cy="46" rx="30" ry="19" transform="rotate(28 114 46)" fill="#EAF8FF" fill-opacity=".92" stroke="#86ABC0" stroke-width="3.5"/></g>' +
    '<path d="M65 50C59 30 48 22 39 20M95 50c6-20 17-28 26-30" fill="none" stroke="#3A2410" stroke-width="4.5" stroke-linecap="round"/>' +
    '<circle cx="38" cy="19" r="7.5" fill="#3A2410"/><circle cx="122" cy="19" r="7.5" fill="#3A2410"/>' +
    '<circle cx="36" cy="17" r="2.4" fill="#fff" opacity=".7"/><circle cx="120" cy="17" r="2.4" fill="#fff" opacity=".7"/>' +
    '<ellipse cx="80" cy="90" rx="52" ry="47" fill="url(#vzB)"/>' +
    '<g clip-path="url(#vzClip)"><path d="M22 113q58 22 116 0v13q-58 22-116 0z" fill="#3A2410"/><path d="M30 135q50 17 100 0v30H30z" fill="#3A2410"/></g>' +
    '<ellipse cx="80" cy="90" rx="52" ry="47" fill="none" stroke="#3A2410" stroke-width="5"/>' +
    '<ellipse cx="62" cy="82" rx="12" ry="14" fill="#fff" stroke="#3A2410" stroke-width="3.5"/><ellipse cx="98" cy="82" rx="12" ry="14" fill="#fff" stroke="#3A2410" stroke-width="3.5"/>' +
    '<g class="pupil"><circle cx="64" cy="85" r="7" fill="#3A2410"/><circle cx="100" cy="85" r="7" fill="#3A2410"/><circle cx="66.6" cy="81.6" r="2.6" fill="#fff"/><circle cx="102.6" cy="81.6" r="2.6" fill="#fff"/></g>' +
    '<g class="lid"><ellipse cx="62" cy="82" rx="13" ry="15" fill="#FFC21A" stroke="#3A2410" stroke-width="3"/><ellipse cx="98" cy="82" rx="13" ry="15" fill="#FFC21A" stroke="#3A2410" stroke-width="3"/></g>' +
    '<ellipse cx="45" cy="101" rx="8" ry="5" fill="#FF7E98" opacity=".7"/><ellipse cx="115" cy="101" rx="8" ry="5" fill="#FF7E98" opacity=".7"/>' +
    '<path d="M70 101q10 13 20 0z" fill="#C2452E" stroke="#3A2410" stroke-width="3.5" stroke-linejoin="round"/>' +
    '</svg>';
  Array.prototype.forEach.call(document.querySelectorAll('.vz-slot'), function (el) { el.innerHTML = VIZIK; });

  function icon(id) { return '<svg aria-hidden="true"><use href="#' + id + '"/></svg>'; }
  function starsHTML(n, cls) {
    var s = '<span class="stars ' + (cls || '') + '">';
    for (var i = 0; i < 3; i++) s += '<svg viewBox="0 0 24 24" class="' + (i < n ? 'on' : '') + '"><use href="#i-star"/></svg>';
    return s + '</span>';
  }

  var jarSeq = 0;
  function makeJar(el, label) {
    var id = 'jarclip' + (++jarSeq);
    var shape = 'M27 34h46c5 0 8 3 8 8v2c8 6 12 13 12 22v35c0 10-7 17-17 17H24c-10 0-17-7-17-17V66c0-9 4-16 12-22v-2c0-5 3-8 8-8z';
    el.innerHTML = '<div class="jar"><svg viewBox="0 0 100 124" aria-hidden="true">' +
      '<defs><clipPath id="' + id + '"><path d="' + shape + '"/></clipPath></defs>' +
      '<path d="' + shape + '" fill="rgba(255,255,255,.4)"/>' +
      '<g clip-path="url(#' + id + ')"><g class="lvl" style="transform:translateY(118px)">' +
      '<path class="wv2" d="M0 5q12.5-7 25 0t25 0 25 0 25 0 25 0 25 0V140H0z" fill="#FFC53A"/>' +
      '<path class="wv" d="M0 8q12.5-6 25 0t25 0 25 0 25 0 25 0 25 0V140H0z" fill="url(#honeyG)"/>' +
      '</g></g>' +
      '<path d="' + shape + '" fill="none" stroke="#fff" stroke-width="3.5"/>' +
      '<path d="M19 54q-5 20 0 42" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".75"/>' +
      '<rect x="20" y="16" width="60" height="17" rx="6" fill="#C8741A" stroke="#8F4F00" stroke-width="2.5"/>' +
      '<path d="M24 22.5h52" stroke="#E9A04A" stroke-width="2.2" stroke-linecap="round"/>' +
      '<rect x="31" y="70" width="38" height="21" rx="6" fill="#FFF6DD" stroke="#C98500" stroke-width="2"/>' +
      '<text x="50" y="85" text-anchor="middle" font-family="Fredoka, Nunito, sans-serif" font-weight="700" font-size="12.5" fill="#8F4F00">BAL</text>' +
      '</svg></div><div class="jar-num"><small>' + (label || 'BAL') + '</small><b>0</b></div>';
    var lvl = el.querySelector('.lvl'), num = el.querySelector('.jar-num b'), jar = el.querySelector('.jar'), cur = -1;
    return {
      set: function (v) {
        v = clamp(v || 0, 0, 100);
        lvl.style.transform = 'translateY(' + (118 - v * 0.8).toFixed(1) + 'px)';
        var r = Math.round(v);
        if (r !== cur) { num.textContent = r; cur = r; }
      },
      joy: function () { jar.classList.remove('full'); void jar.offsetWidth; jar.classList.add('full'); },
      label: function (t) { el.querySelector('.jar-num small').textContent = t; }
    };
  }

  /* ------------------------------------------------------------------ durum */
  var G = {
    mode: 'home', sub: '', li: 0, level: null, P: null, K: 3, ref: Infinity, refC: null,
    scenes: [], main: null, rob: null,
    abc: null, abcScene: null, abcKind: '', abcT: 0, budget: 0, speed: 'auto', slow: null, stepReq: false,
    player: null, playerSSE: 0, playerHoney: 0,
    robot: null, fair: false,
    drag: null, paint: null, focus: -1,
    free: { K: 3, flat: [] },
    labOpen: false,
    params: { SN: 10, limit: 60, maxFE: 6000 },
    t: 0, demoRestart: 0, resultTimer: 0, lastPulse: 0, coachLevel: -1
  };
  var jarMain = makeJar($('jarMain'));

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
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  function setActions(list) {
    var el = $('actions');
    el.innerHTML = '';
    list.forEach(function (a) {
      if (a.node) { el.appendChild(a.node); return; }
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (a.cls || 'btn-cream');
      if (a.id) b.id = a.id;
      b.innerHTML = (a.icon ? icon(a.icon) : '') + '<span>' + a.label + '</span>';
      b.addEventListener('click', function () { Sfx.click(); a.onClick(); });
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
        var tagH = 58, hh = (area.h - gap - tagH) / 2;
        r1 = { x: area.x, y: area.y, w: area.w, h: hh }; r2 = { x: area.x, y: area.y + hh + gap + tagH, w: area.w, h: hh };
      }
      G.rob.setRect(r1, now); G.main.setRect(r2, now);
      placeTags(r1, r2, portrait);
    } else if (G.main) G.main.setRect(area, now);
  }

  function placeTags(r1, r2, portrait) {
    var a = $('tagRobot'), b = $('tagBees'), vs = $('vsBadge');
    if (!portrait) {
      a.style.left = (r1.x + r1.w / 2) + 'px'; a.style.top = (r1.y - 62) + 'px';
      b.style.left = (r2.x + r2.w / 2) + 'px'; b.style.top = (r2.y - 62) + 'px';
      vs.style.left = (r1.x + r1.w + 9) + 'px'; vs.style.top = (r1.y + r1.h / 2) + 'px';
    } else {
      a.style.left = (r1.x + r1.w / 2) + 'px'; a.style.top = (r1.y + 6) + 'px';
      b.style.left = (r2.x + r2.w / 2) + 'px'; b.style.top = (r2.y - 58) + 'px';
      vs.style.left = (r1.x + r1.w - 34) + 'px'; vs.style.top = (r1.y + r1.h + 9) + 'px';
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
    G.P = P; G.K = K;
    startABC(sc, P, K, { SN: 12, limit: 50, maxFE: 4200 }, 'demo');
  }

  function goLevels() {
    closeModal();
    if (G.mode !== 'home' && G.mode !== 'levels') { goHome(); }
    setMode('levels');
    buildLevelGrid();
    layout(false);
  }

  function buildLevelGrid() {
    var grid = $('levelGrid');
    grid.innerHTML = '';
    LEVELS.forEach(function (L, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'hextile';
      b.setAttribute('aria-label', (i + 1) + '. çayır: ' + L.name + ', ' + (store.stars[L.id] || 0) + ' yıldız');
      b.innerHTML = '<span class="num">' + (i + 1) + '</span><span class="hx"><canvas width="240" height="128"></canvas><span class="tn">' + L.name + '</span>' + starsHTML(store.stars[L.id] || 0) + '</span>';
      b.addEventListener('click', function () { Sfx.click(); startPlay(i); });
      grid.appendChild(b);
      drawPreview(b.querySelector('canvas'), L.make(), L.iris);
    });
    var f = document.createElement('button');
    f.type = 'button'; f.className = 'hextile free';
    f.innerHTML = '<span class="num">+</span><span class="hx"><canvas width="240" height="128"></canvas><span class="tn">Kendi çayırın</span><span class="stars"></span></span>';
    f.addEventListener('click', function () { Sfx.click(); startFree(); });
    grid.appendChild(f);
    var g = f.querySelector('canvas').getContext('2d'), rr = E.makeRng(5);
    for (var q = 0; q < 34; q++) {
      var x = 16 + rr() * 208, y = 14 + rr() * 100;
      g.fillStyle = '#FFFBEA'; g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FFC21A'; g.beginPath(); g.arc(x, y, 1.3, 0, Math.PI * 2); g.fill();
    }
  }

  function drawPreview(cv, P, iris) {
    var g = cv.getContext('2d'), b = E.bounds(P), W = cv.width, H = cv.height, pad = 12;
    var s = Math.min((W - 2 * pad) / (b.xmax - b.xmin), (H - 2 * pad) / (b.ymax - b.ymin));
    var ox = (W - (b.xmax - b.xmin) * s) / 2, oy = (H - (b.ymax - b.ymin) * s) / 2;
    for (var i = 0; i < P.n; i++) {
      var x = ox + (P.x[i] - b.xmin) * s, y = H - (oy + (P.y[i] - b.ymin) * s);
      g.fillStyle = iris ? '#D9C2FF' : '#FFFBEA';
      g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#FFC21A'; g.beginPath(); g.arc(x, y, 1.3, 0, Math.PI * 2); g.fill();
    }
  }

  function updateLevelChip() {
    var L = G.level, idx = G.li === 'free' ? '+' : (G.li + 1);
    $('lvNum').textContent = idx;
    $('lvName').textContent = L ? L.name : '';
    $('lvStars').innerHTML = L && L.id !== 'free' ? starsHTML(store.stars[L.id] || 0, 'sm').replace(/^<span class="stars sm">|<\/span>$/g, '') : '';
  }

  /* ---- oyun: kovanları yerleştir → arıları çağır → sonuç */
  function startPlay(li) {
    closeModal(); stopRun();
    var L = LEVELS[li];
    G.li = li; G.level = L; G.K = L.K;
    G.P = L.make();
    var ref = E.reference(G.P, G.K, 60, 7);
    G.ref = ref.sse; G.refC = ref.C;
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
    jarMain.label('SENİN BALIN');
    updatePlayerHoney(true);
    coach('Kovanları sürükle, çiçeklerin yanına koy!', 'Kovan çiçeklere ne kadar yakınsa arılar o kadar çok bal yapar.');
    setActions([{ label: 'Arıları çağır', icon: 'i-bee', cls: 'btn-lg attn', id: 'bCall', onClick: callBees }]);
    labReset();
    if (!store.dragged) setTimeout(showHand, 900);
  }

  function updatePlayerHoney(silent) {
    G.playerSSE = E.sse(G.P, G.player, G.K);
    G.playerHoney = E.honey(G.ref, G.playerSSE);
    jarMain.set(G.playerHoney);
    if (silent) { G.coachLevel = starsOf(G.playerHoney); return; }
    var lvl = starsOf(G.playerHoney);
    if (lvl > G.coachLevel) {
      if (lvl === 3) { coach('Harika! Neredeyse en iyi yer.', 'Şimdi arıları çağır, bakalım onlar ne bulacak?'); jarMain.joy(); }
      else if (lvl === 2) coach('Çok iyi! Biraz daha yaklaştır.', 'Her renkteki çiçeklerin tam ortasını bul.');
      else if (lvl === 1) coach('Güzel, bal artıyor!', 'Kovanlar çiçek bahçelerine gitsin.');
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
    jarMain.label('ARILARIN BALI');
    startABC(G.main, G.P, G.K, G.params, 'play');
    coach('Arılar iş başında!', 'Her arı bir planı dener. İyi planlara daha çok arı koşar.');
    setActions([{ label: 'Sonuca atla', icon: 'i-next', onClick: skipToEnd }]);
  }

  /* ---- ABC'yi sürmek */
  function startABC(sc, P, K, p, kind) {
    var abc = new E.ABC(P, K, { SN: p.SN, limit: p.limit, maxFE: p.maxFE });
    G.abc = abc; G.abcScene = sc; G.abcKind = kind; G.abcT = 0; G.budget = 0; G.slow = null; G.stepReq = false;
    sc.hives = []; sc.focus = G.focus = -1;
    sc.initPlans(abc.SN); sc.spawnColony(abc.SN); sc.plansOn = true;
    tuneSpeed();
    if (kind !== 'demo') labReset();
  }

  function tuneSpeed() {
    var sc = G.abcScene;
    if (!sc) return;
    var sp = G.abcKind === 'demo' ? 'demo' : G.speed;
    var v = { step: 300, slow: 300, mid: 380, fast: 560, auto: 440, demo: 320 }[sp];
    var pr = { step: 6, slow: 6, mid: 10, fast: 16, auto: 13, demo: 8 }[sp];
    sc.setBeeSpeed(v); sc.planRate = pr;
    sc.hiveRate = sp === 'slow' || sp === 'step' ? 6 : 9;
  }

  function driveABC(dt) {
    var A = G.abc;
    if (!A) return;
    if (A.done && !G.slow) return;
    var sp = G.abcKind === 'demo' ? 'demo' : G.speed;
    if (sp === 'step' || sp === 'slow') { driveSlow(dt); return; }
    G.abcT += dt;
    var rate;
    if (sp === 'demo') rate = 70;
    else if (sp === 'mid') rate = 24;
    else if (sp === 'fast') rate = 1500;
    else rate = G.abcT < 1 ? 24 : lerp(24, A.maxFE / 2.4, smooth((G.abcT - 1) / 3));
    G.budget += rate * dt;
    var n = Math.min(Math.floor(G.budget), 6000), mode = sp === 'mid' ? 'mid' : 'fast';
    G.budget -= n;
    for (var i = 0; i < n; i++) {
      var ev = A.step();
      if (!ev) break;
      commitEvent(ev, mode);
    }
    if (A.done) onAbcDone();
  }

  function driveSlow(dt) {
    var A = G.abc, s = G.slow, sc = G.abcScene;
    if (!s) {
      if (A.done) { onAbcDone(); return; }
      if (G.speed === 'step' && !G.stepReq) return;
      G.stepReq = false;
      var ev = A.step();
      if (!ev) { onAbcDone(); return; }
      s = G.slow = { ev: ev, stage: 'fly', t: 0, bee: null, fx: null };
      labEvent(ev, 'slow');
      if (ev.type === 'init' || ev.type === 'scout') {
        commitEvent(ev, 'slow-nolab');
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
        if (ev.accepted) { sc.spark(cx, cy, '#B8FF9A', true); Sfx.ok(); } else { sc.cross(cx, cy); Sfx.no(); }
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
    if ((s.stage === 'fly' || s.stage === 'show') && s.ev.type !== 'init' && s.ev.type !== 'scout') commitEvent(s.ev, 'silent');
    if (s.fx) { s.fx.res = s.ev.accepted ? 1 : -1; s.fx.tRes = s.fx.t; }
    G.slow = null;
    if (G.focus < 0 && G.abcScene) G.abcScene.focus = -1;
  }

  function skipToEnd() {
    var A = G.abc;
    if (A && !A.done) {
      flushSlow();
      var ev;
      while ((ev = A.step())) commitEvent(ev, 'silent');
      if (G.focus < 0 && G.abcScene) G.abcScene.focus = -1;
    }
    if (G.robot) finishRobot(true);
    if (A) onAbcDone();
  }

  function onAbcDone() {
    var A = G.abc;
    if (!A || A.reported) return;
    A.reported = true;
    if (A.bestF < G.ref) G.ref = A.bestF;
    if (G.abcKind === 'demo') { G.demoRestart = G.t + 2.6; return; }
    Sfx.buzz(0);
    if (G.abcKind === 'play') {
      setMode(G.mode, 'done');
      jarMain.set(E.honey(G.ref, A.bestF)); jarMain.joy();
      coach('Arılar bitirdi!', 'Bakalım kim daha çok bal yaptı?');
      setActions([
        { label: 'Tekrar dene', icon: 'i-replay', onClick: function () { closeModal(); enterTry(G.player); } },
        { label: 'Sonucu göster', icon: 'i-flag', cls: 'btn', onClick: showPlayResult }
      ]);
      G.resultTimer = setTimeout(showPlayResult, 900);
    } else if (G.abcKind === 'race') maybeFinishRace();
  }

  /* ---- sonuç ekranı */
  function showPlayResult() {
    var A = G.abc;
    if (!A) return;
    var me = E.honey(G.ref, G.playerSSE), bees = E.honey(G.ref, A.bestF), st = starsOf(me);
    var id = G.level.id;
    if (id !== 'free' && st > (store.stars[id] || 0)) { store.stars[id] = st; save(); updateLevelChip(); }
    var title = ['Bir daha dene!', 'Güzel!', 'Harika!', 'Süper!'][st];
    var msg = me >= bees - 0.5 ? 'Arılar kadar iyi buldun!' :
      st >= 2 ? 'Çok yaklaştın! Arılar biraz daha iyi bir yer buldu.' :
        'Arılar daha iyi bir yer buldu. Kovanlarını arıların yerine taşımayı dene!';
    var isLast = G.li === LEVELS.length - 1 || G.li === 'free';
    var html = '<h2>' + title + '</h2>' + starsHTML(st, 'big') +
      '<div class="vsjars"><div class="vj" id="vjMe"></div><div class="vj" id="vjBees"></div></div>' +
      '<p class="msg">' + msg + '</p>' +
      '<p class="sci">Senin SSE: <b>' + fse(G.playerSSE) + '</b> · Arıların SSE: <b>' + fse(A.bestF) + '</b> · ' +
      f0(A.fe) + ' FE, ' + A.cycle + ' cycle, ' + A.scouts + ' scout · bilinen en iyi: ' + fse(G.ref) + '</p>' +
      '<div class="row">' +
      '<button class="btn btn-cream" id="rAgain" type="button">' + icon('i-replay') + 'Tekrar dene</button>' +
      '<button class="btn btn-cream" id="rRace" type="button">' + icon('i-robot') + 'Robotla yarıştır</button>' +
      '<button class="btn" id="rNext" type="button">' + (isLast ? 'Yeni çayır' : 'Sonraki çayır') + icon('i-next') + '</button>' +
      '</div>';
    openModal(html);
    var j1 = makeJarCard($('vjMe'), 'Sen', 'senin kovanların'), j2 = makeJarCard($('vjBees'), 'Arılar', 'ABC');
    setTimeout(function () { j1.set(me); j2.set(bees); }, 250);
    if (bees > me + 0.5) $('vjBees').classList.add('win'); else $('vjMe').classList.add('win');
    var starEls = document.querySelectorAll('#modalCard .stars.big svg');
    Array.prototype.forEach.call(starEls, function (s, i) {
      s.style.animationDelay = (0.35 + i * 0.28) + 's';
      if (i < st) setTimeout(function () { Sfx.star(i); }, 350 + i * 280);
    });
    if (st >= 2) setTimeout(function () { M.burst(innerWidth / 2, innerHeight * 0.35, st === 3 ? 140 : 70); Sfx.win(); }, 380 + st * 280);
    vizikHappy();
    $('rAgain').onclick = function () { Sfx.click(); closeModal(); enterTry(G.player); };
    $('rRace').onclick = function () { Sfx.click(); startRace(G.li); };
    $('rNext').onclick = function () { Sfx.click(); if (G.li === 'free') startFree(); else if (isLast) startFree(); else startPlay(G.li + 1); };
    $('rNext').focus();
  }

  function makeJarCard(el, name, sub) {
    var box = document.createElement('div');
    el.appendChild(box);
    var j = makeJar(box, name.toUpperCase());
    var p = document.createElement('p');
    p.innerHTML = name + '<small>' + sub + '</small>';
    el.appendChild(p);
    return j;
  }

  function vizikHappy() {
    var v = document.querySelector('.vz-coach .vizik');
    if (!v) return;
    v.classList.remove('happy'); void v.getBoundingClientRect(); v.classList.add('happy');
  }

  /* ---- robotla yarış */
  function levelFor(li) { return li === 'free' ? G.freeLevel : LEVELS[li]; }

  function startRace(li) {
    closeModal(); stopRun();
    var L = levelFor(li);
    if (!L) { li = 1; L = LEVELS[1]; }
    G.li = li; G.level = L; G.K = L.K;
    G.P = L.make();
    var ref = E.reference(G.P, G.K, 60, 7);
    G.ref = ref.sse; G.refC = ref.C;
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
    setRobotStart(L.trap ? 'trap' : 'random', true);
    resetTags();
    coach('Robotun kovanlarını istediğin yere koy.', 'Robot k-means, arılar ABC kullanır. Hazırsan yarışı başlat!');
    var acts = [];
    if (L.trap) acts.push({ label: 'Tuzak', icon: 'i-trap', onClick: function () { setRobotStart('trap'); } });
    acts.push({ label: 'Rastgele', icon: 'i-dice', onClick: function () { setRobotStart('random'); } });
    acts.push({ label: 'Başlat', icon: 'i-flag', cls: 'btn-lg btn-green attn', id: 'bGo', onClick: runRace });
    setActions(acts);
    labReset();
  }

  function setRobotStart(kind, silent) {
    var L = G.level, C;
    if (kind === 'trap' && L.trap) C = Float64Array.from(L.trap);
    else C = E.forgy(G.P, G.K, E.makeRng((Math.random() * 1e9) >>> 0));
    G.rob.setHives(C, !!silent);
    G.rob.bob = true;
    if (!silent) { Sfx.pop(); toast(kind === 'trap' ? 'Tuzak başlangıç: iki kovan aynı yerde başlıyor.' : 'Kovanlar rastgele çiçeklerden başlıyor.'); }
    updateTag('tagRobot', 0, E.honey(G.ref, E.sse(G.P, C, G.K)));
  }

  function runRace() {
    if (G.sub !== 'setup' && G.sub !== 'done') return;
    closeModal();
    var start = G.raceStartC && G.sub === 'done' ? G.raceStartC : G.rob.hiveTargets();
    G.raceStartC = Float64Array.from(start);
    G.rob.setHives(start, true);
    G.rob.bob = false; G.rob.plans = [];
    setMode('race', 'running');
    resetTags();
    var maxFE = G.params.maxFE;
    if (!G.fair) {
      var km = E.kmeans(G.P, start, G.K, 500), curve = [];
      for (var s = 1; s < km.hist.length; s++) curve.push([s, E.sse(G.P, km.hist[s], G.K)]);
      G.robot = { kind: 'single', km: km, idx: 0, fe: 0, t: 0, stepDur: 0.62, done: false, bestF: E.sse(G.P, start, G.K), curve: curve };
    } else {
      var mm = E.kmeansMulti(G.P, G.K, maxFE, (Math.random() * 1e9) >>> 0), steps = [], fe = 0, best = Infinity, bestC = null, mcurve = [];
      mm.runs.forEach(function (run) {
        fe += 1;
        var s0 = E.sse(G.P, run.C0, G.K);
        steps.push({ C: run.C0, fe: fe, sse: s0 });
        for (var q = 1; q < run.res.hist.length; q++) {
          fe += 1;
          var sq = E.sse(G.P, run.res.hist[q], G.K);
          steps.push({ C: run.res.hist[q], fe: fe, sse: sq });
        }
      });
      steps.forEach(function (st) { if (st.sse < best) { best = st.sse; bestC = st.C; mcurve.push([st.fe, best]); } st.best = best; st.bestC = bestC; });
      G.robot = { kind: 'multi', steps: steps, i: -1, fe: 0, done: false, bestF: Infinity, curve: mcurve, runs: mm.runs.length };
      G.rob.initPlans(1);
    }
    startABC(G.main, G.P, G.K, G.params, 'race');
    coach('Yarış başladı!', G.fair ? 'Bu kez robot da aynı FE bütçesini kullanıyor: takılınca yeniden başlıyor (multi-start).' : 'Robot her adımda kovanları kendi çiçeklerinin ortasına taşır.');
    setActions([{ label: 'Sonuca atla', icon: 'i-next', onClick: skipToEnd }]);
  }

  function driveRobot(dt) {
    var R = G.robot;
    if (!R || R.done) return;
    if (R.kind === 'single') {
      R.t += dt;
      while (R.t >= R.stepDur && !R.done) {
        R.t -= R.stepDur;
        R.idx++; R.fe = R.idx;
        var C = R.km.hist[R.idx];
        G.rob.setHives(C);
        R.bestF = E.sse(G.P, C, G.K);
        Sfx.tick();
        if (R.idx >= R.km.hist.length - 1) finishRobot(false);
      }
    } else {
      var target = G.abc && !G.abc.done ? G.abc.fe : Infinity, last = null;
      while (R.i + 1 < R.steps.length && R.steps[R.i + 1].fe <= target) { R.i++; last = R.steps[R.i]; }
      if (last) {
        R.fe = last.fe;
        G.rob.setPlan(0, last.C, 'move');
        if (last.best < R.bestF - 1e-9) {
          R.bestF = last.best;
          var cur = G.rob.hiveTargets();
          if (cur.length === last.bestC.length) G.rob.setHives(E.reorder(last.bestC, E.matchOrder(cur, last.bestC, G.K)));
          else G.rob.setHives(last.bestC);
          G.rob.pulseHives();
        }
      }
      if (R.i >= R.steps.length - 1) finishRobot(false);
    }
  }

  function finishRobot(skip) {
    var R = G.robot;
    if (!R || R.done) return;
    if (R.kind === 'single') {
      R.idx = R.km.hist.length - 1; R.fe = R.km.fe; R.bestF = R.km.sse;
      G.rob.setHives(R.km.C, skip);
    } else {
      var last = R.steps[R.steps.length - 1];
      R.i = R.steps.length - 1; R.fe = last.fe; R.bestF = last.best;
      G.rob.setHives(E.reorder(last.bestC, E.matchOrder(G.rob.hiveTargets(), last.bestC, G.K)), skip);
      G.rob.plans = [];
    }
    R.done = true;
    if (R.bestF > G.ref * 1.01 && G.abc && !G.abc.done) {
      coach('Robot durdu! Daha iyi bir yer göremiyor.', 'Buna local minimum denir. Arılar hâlâ arıyor...');
      $('tagRobot').classList.add('stuck');
    }
    maybeFinishRace();
  }

  function maybeFinishRace() {
    if (!G.robot || !G.robot.done || !G.abc || !G.abc.done || G.sub === 'done') return;
    setMode('race', 'done');
    Sfx.buzz(0);
    setActions([
      { label: 'Tekrar yarış', icon: 'i-replay', onClick: function () { setMode('race', 'done'); runRace(); } },
      { label: 'Sonucu göster', icon: 'i-flag', cls: 'btn', onClick: showRaceResult }
    ]);
    G.resultTimer = setTimeout(showRaceResult, 900);
  }

  function showRaceResult() {
    var R = G.robot, A = G.abc;
    G.ref = Math.min(G.ref, R.bestF, A.bestF);
    var rh = E.honey(G.ref, R.bestF), ah = E.honey(G.ref, A.bestF);
    var tie = Math.abs(R.bestF - A.bestF) <= 1e-3 * A.bestF, beesWin = !tie && A.bestF < R.bestF;
    var title = tie ? 'Berabere!' : beesWin ? 'Arılar kazandı!' : 'Robot kazandı!';
    var msg;
    if (!G.fair) {
      msg = beesWin ? 'Robot çok hızlıydı (' + f0(R.fe) + ' FE) ama kötü başlangıç yüzünden takıldı: local minimum. Arılar ' + f0(A.fe) + ' FE harcadı ve daha iyi planı buldu.' :
        tie ? 'İkisi de en iyi planı buldu. Robot iyi bir yerden başladı; k-means’in sonucu başlangıca bağlı.' :
          'Robot iyi başladı ve kazandı! Arılara daha çok FE vermeyi dene.';
    } else {
      msg = tie ? 'Aynı FE bütçesiyle k-means (multi-start, ' + f0(R.runs) + ' başlangıç) de en iyi planı buldu. İlk yarıştaki fark kötü başlangıçtan geliyordu; adil karşılaştırma böyle yapılır (Mernik vd. 2015). Bilim masasından FE bütçesini 400’e indirip tekrar dene: k-means önde biter.' :
        beesWin ? 'Aynı FE bütçesinde arılar biraz daha iyi bir plan buldu.' :
          'Aynı FE bütçesinde k-means multi-start daha iyi bir plan buldu. Bu kadar küçük bir bütçe ABC’ye yetmiyor; k-means++ ile yeniden başlamak çok ucuz.';
    }
    $('tagRobot').classList.toggle('win', !beesWin && !tie);
    $('tagBees').classList.toggle('win', beesWin);
    var html = '<h2>' + title + '</h2>' +
      '<div class="vsjars"><div class="vj" id="vjRob"></div><div class="vj" id="vjBee"></div></div>' +
      '<p class="msg">' + msg + '</p>' +
      '<p class="sci">k-means: SSE <b>' + fse(R.bestF) + '</b> (' + f0(R.fe) + ' FE' + (R.kind === 'single' ? ', ' + R.km.moves + ' adım' : ', ' + f0(R.runs) + ' başlangıç') + ') · ABC: SSE <b>' + fse(A.bestF) + '</b> (' + f0(A.fe) + ' FE, ' + A.scouts + ' scout) · bilinen en iyi: ' + fse(G.ref) + '</p>' +
      '<div class="row">' +
      '<button class="btn btn-cream" id="rRe" type="button">' + icon('i-replay') + 'Tekrar yarış</button>' +
      '<button class="btn btn-cream" id="rFair" type="button">' + icon('i-scale') + (G.fair ? 'Tek başlangıç' : 'Adil yarış (aynı FE)') + '</button>' +
      '<button class="btn" id="rBack" type="button">Çayıra dön' + icon('i-next') + '</button>' +
      '</div>';
    openModal(html);
    var j1 = makeJarCard($('vjRob'), 'Robot', 'k-means'), j2 = makeJarCard($('vjBee'), 'Arılar', 'ABC');
    setTimeout(function () { j1.set(rh); j2.set(ah); }, 250);
    if (beesWin) $('vjBee').classList.add('win'); else if (!tie) $('vjRob').classList.add('win');
    if (beesWin || tie) { setTimeout(function () { M.burst(innerWidth / 2, innerHeight * 0.35, 90); Sfx.win(); }, 400); }
    else Sfx.lose();
    $('rRe').onclick = function () { Sfx.click(); closeModal(); setMode('race', 'done'); runRace(); };
    $('rFair').onclick = function () { Sfx.click(); G.fair = !G.fair; $('cFair').checked = G.fair; closeModal(); setMode('race', 'done'); runRace(); };
    $('rBack').onclick = function () { Sfx.click(); if (G.li === 'free') { startPlayFree(); } else startPlay(G.li); };
    $('rRe').focus();
  }

  function resetTags() {
    ['tagRobot', 'tagBees'].forEach(function (id) { $(id).classList.remove('win', 'stuck'); updateTag(id, 0, 0); });
  }

  function updateTag(id, fe, honey) {
    var el = $(id);
    el.querySelector('[data-k="fe"]').textContent = f0(fe);
    el.querySelector('[data-k="bar"]').style.width = clamp(honey, 0, 100) + '%';
    el.querySelector('[data-k="honey"]').textContent = 'bal ' + Math.round(honey);
  }

  /* ---- kendi çayırın */
  function startFree() {
    closeModal(); stopRun();
    var sc = new MW.Scene({ style: 'bee' });
    sc.world = { xmin: 0, xmax: 16, ymin: 0, ymax: 10 };
    G.free.flat = [];
    G.P = E.makePoints([]);
    sc.setData(G.P, G.free.K, null, G.t);
    G.scenes = [sc]; G.main = sc; G.rob = null;
    G.li = 'free'; G.level = { id: 'free', name: 'Kendi çayırın', K: G.free.K };
    setMode('free', 'draw');
    layout(true);
    updateLevelChip();
    coach('Çayıra dokun, çiçek ek!', 'Parmağını sürükleyerek de ekebilirsin. Sonra kovan sayısını seç.');
    freeActions();
    labReset();
  }

  function freeActions() {
    var k = document.createElement('div');
    k.className = 'kpick glass';
    k.innerHTML = '<button class="btn btn-sm btn-cream" type="button" aria-label="Bir kovan eksilt">−</button><b>' + icon('i-hive') + '<span>' + G.free.K + '</span></b><button class="btn btn-sm btn-cream" type="button" aria-label="Bir kovan ekle">+</button>';
    var bs = k.querySelectorAll('button');
    bs[0].onclick = function () { Sfx.click(); G.free.K = Math.max(2, G.free.K - 1); k.querySelector('b span').textContent = G.free.K; };
    bs[1].onclick = function () { Sfx.click(); G.free.K = Math.min(6, G.free.K + 1); k.querySelector('b span').textContent = G.free.K; };
    setActions([
      { node: k },
      { label: 'Rastgele', icon: 'i-dice', onClick: randomMeadow },
      { label: 'Temizle', icon: 'i-broom', onClick: function () { G.free.flat = []; refreshFree(); } },
      { label: 'Bitti', icon: 'i-check', cls: 'btn-green', onClick: freeDone }
    ]);
  }

  function plant(sx, sy, count, spread) {
    var sc = G.main, w = sc.world;
    if (!sc.contains(sx, sy)) return;
    var wx = sc.wx(sx), wy = sc.wy(sy);
    for (var i = 0; i < count && G.free.flat.length < 1000; i++) {
      var r = Math.sqrt(-2 * Math.log(Math.random() + 1e-9)) * (spread || 0.32), a = Math.random() * Math.PI * 2;
      var x = clamp(wx + Math.cos(a) * r, w.xmin, w.xmax), y = clamp(wy + Math.sin(a) * r, w.ymin, w.ymax);
      G.free.flat.push(x, y);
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
    while (spec.length < K && guard++ < 500) { // bahçeler birbirinden ayrık dursun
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
    if (n < Math.max(12, K * 4)) { toast('Biraz daha çiçek ek!'); return; }
    var flat = G.free.flat.slice(), world = G.main.world;
    G.freeLevel = {
      id: 'free', name: 'Kendi çayırın', K: K, maxFE: Math.max(3000, 2000 * K), trap: null, world: world,
      make: function () { return E.makePoints(flat); }
    };
    startPlayFree();
  }

  function startPlayFree() {
    closeModal(); stopRun();
    var L = G.freeLevel;
    G.li = 'free'; G.level = L; G.K = L.K;
    G.P = L.make();
    var ref = E.reference(G.P, G.K, 60, 7);
    G.ref = ref.sse; G.refC = ref.C;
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
    el.style.setProperty('--x0', (sc.sx(h.x) - 26) + 'px'); el.style.setProperty('--y0', (sc.sy(h.y) - 14) + 'px');
    el.style.setProperty('--x1', (sc.sx(G.refC[2 * best]) - 26) + 'px'); el.style.setProperty('--y1', (sc.sy(G.refC[2 * best + 1]) - 8) + 'px');
    el.classList.add('show');
  }
  function hideHand() { $('hand').classList.remove('show'); }

  /* ------------------------------------------------------------------ modallar */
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
    var jarIco = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h10M8 5v2c-2 1-3 3-3 5v6c0 1.5 1 2.5 2.5 2.5h9c1.5 0 2.5-1 2.5-2.5v-6c0-2-1-4-3-5V5" fill="#FFC53A" stroke="#8F4F00" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    var html = '<h2>Nasıl oynanır?</h2><div class="howto">' +
      '<div class="hc">' + icon('i-flower') + '<div><b>Çiçekler</b><span>Her çiçek bir veri noktası. Aynı renkteki çiçekler aynı kovana polen taşır.</span></div></div>' +
      '<div class="hc">' + icon('i-hive') + '<div><b>Kovanlar</b><span>Kovanlar küme merkezleri. Onları sürükleyip çiçek bahçelerinin ortasına koy.</span></div></div>' +
      '<div class="hc">' + jarIco + '<div><b>Bal</b><span>Arılar ne kadar az uçarsa o kadar çok bal yapar. Toplam karesel uçuş yolu, kümelemedeki SSE’dir.</span></div></div>' +
      '<div class="hc">' + icon('i-bee') + '<div><b>Arılar (ABC)</b><span>Employed bee kendi planını biraz değiştirir, onlooker bee iyi planlara gider, scout bee tükenen planı bırakıp yenisini arar.</span></div></div>' +
      '<div class="hc">' + icon('i-robot') + '<div><b>Robot (k-means)</b><span>Hızlıdır ama kötü başlarsa takılır. Buna local minimum denir.</span></div></div>' +
      '<div class="hc">' + icon('i-lab') + '<div><b>Bilim masası</b><span>Sağ üstteki Bilim düğmesi ABC’nin içini açar: FE sayacı, food source’lar, roulette wheel ve yakınsama grafiği.</span></div></div>' +
      '</div><div class="row"><button class="btn" id="hOk" type="button">' + icon('i-check') + 'Anladım</button></div>';
    openModal(html);
    $('hOk').onclick = function () { Sfx.click(); closeModal(); };
    $('hOk').focus();
  }

  /* ------------------------------------------------------------------ bilim masası */
  var LAB = { lines: [], flash: [], kind: [], pick: -1, lastDraw: 0, lastEv: null, dirty: true };

  function labReset() {
    LAB.lines = []; LAB.flash = []; LAB.kind = []; LAB.pick = -1; LAB.lastEv = null;
    $('narr').innerHTML = '<p>' + (G.mode === 'race' ? 'Yarış başlayınca arıların her fitness evaluation’ı (FE) burada yazılır.' : 'Arıları çağırınca her fitness evaluation (FE) burada yazılır.') + '</p>';
    setPhase('');
    LAB.dirty = true;
  }

  function labFlash(i, kind) { LAB.flash[i] = 1; LAB.kind[i] = kind; if (kind === 'onlooker') LAB.pick = i; }

  function describe(ev) {
    var A = G.abc;
    if (ev.type === 'init') return '<b>Initialization</b>: kaynak ' + (ev.i + 1) + ' rastgele kuruldu. SSE = ' + fse(ev.fNew) + '.' + (ev.newBest ? ' <b class="ok">Şimdilik en iyisi.</b>' : '');
    if (ev.type === 'scout') return '<b class="sc">Scout bee</b>: kaynak ' + (ev.i + 1) + ', ' + ev.trialBefore + ' denemedir iyileşmiyordu (limit = ' + A.limit + '). Terk edildi, yerine rastgele kaynak geldi: SSE = ' + fse(ev.fNew) + '.' + (ev.newBest ? ' <b class="ok">Yeni en iyi!</b>' : '');
    var who = ev.type === 'employed' ? '<b>Employed bee ' + (ev.i + 1) + '</b>: kaynak ' + (ev.i + 1) :
      '<b>Onlooker bee ' + (ev.bee + 1) + '</b>: roulette wheel ile kaynak ' + (ev.i + 1) + ' seçildi (p = ' + f3(ev.p) + ')';
    return who + ', kovan ' + (ev.center + 1) + ', ' + (ev.axis ? 'y' : 'x') + ' koordinatı (partner: kaynak ' + (ev.k + 1) + ', φ = ' + f2(ev.phi) + '). SSE ' +
      fse(ev.fOld) + ' → ' + fse(ev.fNew) + ': ' +
      (ev.accepted ? '<b class="ok">kabul</b> (greedy selection), trial = 0.' : '<b class="no">ret</b>, trial = ' + ev.trial + '.') +
      (ev.newBest ? ' <b class="ok">Yeni en iyi!</b>' : '');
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
    $('narr').innerHTML = LAB.lines.map(function (l, i) { return '<p class="' + (i ? 'old' : '') + '">' + l + '</p>'; }).join('');
  }

  var curPhase = null;
  function setPhase(ph) {
    if (ph === curPhase) return;
    curPhase = ph;
    Array.prototype.forEach.call(document.querySelectorAll('#phases span'), function (s) { s.classList.toggle('on', s.getAttribute('data-ph') === ph); });
  }

  function fitCanvas(cv, h) {
    var dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth || 360, hh = h || Math.round(w * cv.height / cv.width);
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
    var i;
    for (i = 0; i < LAB.flash.length; i++) if (LAB.flash[i] > 0) LAB.flash[i] = Math.max(0, LAB.flash[i] - dt * 2.2);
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
    $('feTxt').textContent = f0(A ? A.fe : 0) + ' / ' + f0(max) + ' FE';
    $('snLbl').textContent = A ? A.SN : G.params.SN;
    if (A && (G.speed === 'fast' || G.speed === 'auto') && LAB.lastEv && !G.slow) {
      LAB.lines = [describe(LAB.lastEv)];
      renderNarr();
      setPhase(A.done ? '' : LAB.lastEv.type);
    }
    if (A && A.done) setPhase('');
    drawComb(A); drawWheel(A); drawChart(A);
  }

  var combCells = [];
  function drawComb(A) {
    var c = fitCanvas($('cvComb')), g = c.g, W = c.w, H = c.h;
    combCells = [];
    if (!A || !A.foods[0]) {
      g.fillStyle = '#A88A63'; g.font = '700 14px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Arılar çalışınca petekler dolar.', W / 2, H / 2);
      return;
    }
    var SN = A.SN, cols = SN <= 10 ? 5 : SN <= 21 ? 7 : 10, rows = Math.ceil(SN / cols);
    var r = Math.min(W / (cols * 1.78 + 1.1), H / (rows * 1.56 + 0.7)), ox = (W - (cols * 1.73 * r + 0.87 * r)) / 2 + 0.87 * r, oy = (H - (rows - 1) * 1.5 * r) / 2;
    var bestI = 0;
    for (var i = 1; i < SN; i++) if (A.fv[i] < A.fv[bestI]) bestI = i;
    for (i = 0; i < SN; i++) {
      var row = Math.floor(i / cols), col = i % cols;
      var x = ox + col * 1.73 * r + (row % 2 ? 0.87 * r : 0), y = oy + row * 1.5 * r, rr = r * 0.9;
      combCells.push([x, y, rr]);
      if (!A.foods[i]) continue;
      var level = clamp(A.bestF / A.fv[i], 0, 1), fl = LAB.flash[i] || 0;
      if (fl > 0) {
        var kc = LAB.kind[i] === 'scout' ? '255,90,50' : LAB.kind[i] === 'onlooker' ? '60,160,255' : '255,190,30';
        g.fillStyle = 'rgba(' + kc + ',' + (0.45 * fl) + ')';
        g.beginPath(); MW.hexPath(g, x, y, rr * 1.32, Math.PI / 6); g.fill();
      }
      g.save();
      g.beginPath(); MW.hexPath(g, x, y, rr, Math.PI / 6);
      g.fillStyle = '#FFF4D6'; g.fill();
      g.clip();
      var hg = g.createLinearGradient(0, y - rr, 0, y + rr);
      hg.addColorStop(0, '#FFD24A'); hg.addColorStop(1, '#F08C00');
      g.fillStyle = hg;
      g.fillRect(x - rr, y + rr - 2 * rr * level, 2 * rr, 2 * rr * level);
      g.restore();
      g.beginPath(); MW.hexPath(g, x, y, rr, Math.PI / 6);
      g.strokeStyle = G.focus === i ? '#1C8BFF' : '#C98500'; g.lineWidth = G.focus === i ? 3 : 1.5; g.stroke();
      var tf = clamp(A.trial[i] / A.limit, 0, 1);
      if (tf > 0) {
        g.strokeStyle = tf > 0.8 ? '#E8384F' : tf > 0.5 ? '#FF9A1F' : '#7BC043'; g.lineWidth = 3; g.lineCap = 'round';
        g.beginPath(); g.arc(x, y, rr * 1.12, -Math.PI / 2, -Math.PI / 2 + tf * Math.PI * 2); g.stroke();
      }
      g.fillStyle = level > 0.55 ? '#5A2E00' : '#8F6A3A';
      g.font = '700 ' + Math.round(rr * 0.62) + 'px Fredoka, Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(i + 1, x, y + 1);
      if (i === bestI) { g.font = Math.round(rr * 0.6) + 'px sans-serif'; g.fillText('★', x + rr * 0.72, y - rr * 0.72); }
    }
  }

  function drawWheel(A) {
    var c = fitCanvas($('cvWheel')), g = c.g, W = c.w, H = c.h, cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2 - 10;
    if (!A || !A.foods[A.SN - 1]) {
      g.strokeStyle = '#EBD9B0'; g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, R - 10, 0, Math.PI * 2); g.stroke();
      return;
    }
    var a0 = -Math.PI / 2;
    for (var i = 0; i < A.SN; i++) {
      var a1 = a0 + A.prob[i] * Math.PI * 2, mid = (a0 + a1) / 2, pick = i === LAB.pick, off = pick ? 6 : 0;
      g.beginPath();
      g.moveTo(cx + Math.cos(mid) * off, cy + Math.sin(mid) * off);
      g.arc(cx + Math.cos(mid) * off, cy + Math.sin(mid) * off, R, a0, a1);
      g.closePath();
      g.fillStyle = pick ? '#3CA2FF' : (i % 2 ? '#FFC94A' : '#FFE08A');
      g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
      if (A.prob[i] > 0.07) {
        g.fillStyle = pick ? '#fff' : '#7A4A00'; g.font = '700 11px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(i + 1, cx + Math.cos(mid) * (R * 0.74 + off), cy + Math.sin(mid) * (R * 0.74 + off));
      }
      a0 = a1;
    }
    g.fillStyle = '#FFFDF6'; g.beginPath(); g.arc(cx, cy, R * 0.42, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7A5A33'; g.font = '700 12px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(LAB.pick >= 0 ? 'kaynak ' + (LAB.pick + 1) : 'p_i', cx, cy);
  }

  function drawChart(A) {
    var c = fitCanvas($('cvChart')), g = c.g, W = c.w, H = c.h, L = 46, Rm = 12, T = 12, B = 26;
    var maxFE = A ? A.maxFE : G.params.maxFE;
    var series = [];
    if (A && A.curve.length) series.push({ pts: A.curve, end: A.fe, col: '#F08C00', w: 3 });
    if (G.robot && G.robot.curve && G.robot.curve.length) {
      var rc = G.robot.curve.filter(function (p) { return p[0] <= Math.max(1, G.robot.fe); });
      if (rc.length) series.push({ pts: rc, end: Math.max(G.robot.fe, G.robot.done ? maxFE : 0), col: '#6E8299', w: 2.5 });
    }
    var ymin = isFinite(G.ref) && G.ref > 0 ? G.ref : 1, ymax = ymin * 2;
    series.forEach(function (s) { s.pts.forEach(function (p) { ymax = Math.max(ymax, p[1]); ymin = Math.min(ymin, p[1]); }); });
    ymin = Math.max(ymin, 1e-6); ymax = Math.max(ymax, ymin * 1.5);
    var lx0 = 0, lx1 = Math.log10(maxFE), ly0 = Math.log10(ymin * 0.92), ly1 = Math.log10(ymax * 1.05);
    function X(fe) { return L + (W - L - Rm) * (Math.log10(Math.max(1, fe)) - lx0) / (lx1 - lx0); }
    function Y(v) { return T + (H - T - B) * (1 - (Math.log10(v) - ly0) / (ly1 - ly0)); }
    g.strokeStyle = '#EAD9B4'; g.lineWidth = 1; g.fillStyle = '#A88A63'; g.font = '700 10.5px Nunito, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'top';
    [1, 10, 100, 1000, 10000].forEach(function (v) {
      if (v > maxFE) return;
      var x = X(v); g.beginPath(); g.moveTo(x, T); g.lineTo(x, H - B); g.stroke(); g.fillText(f0(v), x, H - B + 5);
    });
    g.textAlign = 'right'; g.textBaseline = 'middle';
    var ticks = niceLogTicks(ymin * 0.92, ymax * 1.05);
    ticks.forEach(function (v) { var y = Y(v); g.beginPath(); g.moveTo(L, y); g.lineTo(W - Rm, y); g.stroke(); g.fillText(f0(v), L - 6, y); });
    g.textAlign = 'right'; g.textBaseline = 'bottom'; g.fillText('FE', W - Rm, H - B - 2);
    if (isFinite(G.ref)) {
      g.setLineDash([5, 4]); g.strokeStyle = '#1F9A45'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(L, Y(G.ref)); g.lineTo(W - Rm, Y(G.ref)); g.stroke(); g.setLineDash([]);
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
    });
    if (!series.length) {
      g.fillStyle = '#A88A63'; g.font = '700 13px Nunito, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Henüz veri yok', (L + W) / 2, H / 2 - 6);
    } else {
      g.textAlign = 'left'; g.textBaseline = 'top'; g.font = '800 11px Nunito, sans-serif';
      g.fillStyle = '#F08C00'; g.fillText('ABC', L + 8, T + 2);
      if (series.length > 1) { g.fillStyle = '#6E8299'; g.fillText('k-means', L + 40, T + 2); }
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
    if (i >= 0) toast('Kaynak ' + (i + 1) + ' çayırda parlıyor.');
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
    if (G.mode === 'race' && G.sub !== 'setup') { setMode('race', 'done'); runRace(); return; }
    if ((G.mode === 'play' || G.mode === 'free') && (G.sub === 'bees' || G.sub === 'done')) { rerunBees(); return; }
    toast('Ayarlar kaydedildi. Bir sonraki çalıştırmada kullanılacak.');
  }

  /* ------------------------------------------------------------------ giriş (fare, dokunma, klavye) */
  function sceneAt(x, y) {
    for (var i = 0; i < G.scenes.length; i++) if (G.scenes[i].contains(x, y)) return G.scenes[i];
    return null;
  }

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
        if (G.free.flat.length === 14) coach('Güzel! Biraz daha ekle.', 'Birbirinden uzak birkaç çiçek bahçesi yap.');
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
      x = clamp(x, r.x + 12, r.x + r.w - 12); y = clamp(y, r.y + 30, r.y + r.h - 12);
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
      else if (G.mode === 'home') startPlay(0);
    } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowRight') {
      if (G.abc && !G.abc.done) { if (G.speed !== 'step') setSpeed('step'); G.stepReq = true; }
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
    if (!G.abc || G.abc.done) { toast('Önce arıları çağır.'); return; }
    if (G.speed !== 'step') setSpeed('step');
    G.stepReq = true;
  };
  Array.prototype.forEach.call(document.querySelectorAll('#speedSeg button'), function (b) {
    b.onclick = function () { Sfx.click(); setSpeed(b.getAttribute('data-sp')); };
  });
  $('rSN').oninput = function () { $('oSN').textContent = this.value; };
  $('rLim').oninput = function () { $('oLim').textContent = this.value; };
  $('rFE').oninput = function () { $('oFE').textContent = f0(+this.value); };
  $('cFair').onchange = function () { G.fair = this.checked; };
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
    if (G.abc) driveABC(dt);
    if (G.robot) driveRobot(dt);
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
    var A = G.abc, running = A && !A.done && G.abcKind !== 'demo';
    Sfx.buzz(running ? 1 : 0);
    if (!A || G.abcKind === 'demo') return;
    var h = A.bestF < Infinity ? E.honey(G.ref, A.bestF) : 0;
    if (G.abcKind === 'play') jarMain.set(h);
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

  // test ve sunum için küçük bir kapı: ?seviye=2, ?yaris=2, ?serbest
  var q = new URLSearchParams(location.search);
  if (q.has('ileri')) body.classList.add('snap'); // ekran görüntüsü: geçişler anında biter
  if (q.has('seviye')) startPlay(clamp((+q.get('seviye') || 1) - 1, 0, LEVELS.length - 1));
  else if (q.has('yaris')) startRace(clamp((+q.get('yaris') || 2) - 1, 0, LEVELS.length - 1));
  else if (q.has('serbest')) startFree();
  if (q.has('bilim')) toggleLab(true);
  if (q.has('arilar') && G.sub === 'try') callBees();
  if (q.has('ileri')) advance(Math.min(30, +q.get('ileri') || 3)); // ekran görüntüsü için zamanı ileri sar
  tick(0);

  // test kapısı: arka planda çalışan sekmede zamanı elle ilerletmek için
  function advance(sec) { for (var i = 0, n = Math.round(sec * 60); i < n; i++) tick(1 / 60); }
  window.__ari = { G: G, advance: advance, runRace: runRace, startPlay: startPlay, startRace: startRace, callBees: callBees, skipToEnd: skipToEnd, setSpeed: setSpeed, toggleLab: toggleLab, startFree: startFree };
}());
