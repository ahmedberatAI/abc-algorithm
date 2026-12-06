/* Arı Kolonisi: algoritma motoru (tarayıcıda ve Node'da çalışır).
 *
 * - sse(): kümeleme amaç fonksiyonu (Karaboga ve Ozturk 2011, Eq. 1, etiketsiz):
 *          her nokta en yakın merkeze atanır, karesel uzaklıklar toplanır.
 * - ABC:   temel Artificial Bee Colony. Her step() çağrısı tam olarak 1 fitness evaluation (FE)
 *          yapar ve olayı döndürür. Bütçe FE ile verilir; initialization ve scout FE'leri de sayılır
 *          (Mernik vd. 2015, Algoritma 1). Cycle başına: SN employed + SN onlooker + en fazla 1 scout.
 * - kmeans(): Lloyd algoritması; her atama geçişi 1 FE sayılır.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------------------------------------------------------------- rastgele sayı (seed'li) */
  function makeRng(seed) {
    var a = (seed >>> 0) || 0x9E3779B9;
    function next() {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    var spare = null;
    next.int = function (n) { return Math.floor(next() * n); };
    next.normal = function () {
      if (spare !== null) { var s = spare; spare = null; return s; }
      var u = 0;
      while (u === 0) u = next();
      var v = next(), r = Math.sqrt(-2 * Math.log(u)), th = 2 * Math.PI * v;
      spare = r * Math.sin(th);
      return r * Math.cos(th);
    };
    return next;
  }

  /* ---------------------------------------------------------------- veri */
  function makePoints(flat) {
    var n = flat.length >> 1, x = new Float64Array(n), y = new Float64Array(n);
    for (var i = 0; i < n; i++) { x[i] = flat[2 * i]; y[i] = flat[2 * i + 1]; }
    return { x: x, y: y, n: n };
  }

  // spec: [{x, y, sd, n}] → Gauss bulutları
  function blobs(spec, seed) {
    var r = makeRng(seed), flat = [];
    spec.forEach(function (b) {
      var sx = b.sdx || b.sd, sy = b.sdy || b.sd;
      for (var i = 0; i < b.n; i++) flat.push(b.x + sx * r.normal(), b.y + sy * r.normal());
    });
    return makePoints(flat);
  }

  function bounds(P) {
    var b = { xmin: Infinity, xmax: -Infinity, ymin: Infinity, ymax: -Infinity };
    for (var i = 0; i < P.n; i++) {
      if (P.x[i] < b.xmin) b.xmin = P.x[i];
      if (P.x[i] > b.xmax) b.xmax = P.x[i];
      if (P.y[i] < b.ymin) b.ymin = P.y[i];
      if (P.y[i] > b.ymax) b.ymax = P.y[i];
    }
    return b;
  }

  /* ---------------------------------------------------------------- amaç fonksiyonu */
  // C: [x0, y0, x1, y1, ...] (K merkez, 2K boyut)
  function sse(P, C, K) {
    var s = 0, px = P.x, py = P.y;
    for (var i = 0; i < P.n; i++) {
      var best = Infinity;
      for (var k = 0; k < K; k++) {
        var dx = px[i] - C[2 * k], dy = py[i] - C[2 * k + 1], d = dx * dx + dy * dy;
        if (d < best) best = d;
      }
      s += best;
    }
    return s;
  }

  function assign(P, C, K, out) {
    var lab = out || new Int32Array(P.n);
    for (var i = 0; i < P.n; i++) {
      var best = Infinity, bk = 0;
      for (var k = 0; k < K; k++) {
        var dx = P.x[i] - C[2 * k], dy = P.y[i] - C[2 * k + 1], d = dx * dx + dy * dy;
        if (d < best) { best = d; bk = k; }
      }
      lab[i] = bk;
    }
    return lab;
  }

  /* ---------------------------------------------------------------- k-means (Lloyd) */
  // Bir iterasyon: atama adımı + güncelleme adımı. Boş kalan merkez yerinde kalır.
  function lloydUpdate(P, C, K) {
    var lab = assign(P, C, K), sx = new Float64Array(K), sy = new Float64Array(K), cnt = new Int32Array(K);
    for (var i = 0; i < P.n; i++) { sx[lab[i]] += P.x[i]; sy[lab[i]] += P.y[i]; cnt[lab[i]]++; }
    var Cn = new Float64Array(2 * K);
    for (var k = 0; k < K; k++) {
      Cn[2 * k] = cnt[k] ? sx[k] / cnt[k] : C[2 * k];
      Cn[2 * k + 1] = cnt[k] ? sy[k] / cnt[k] : C[2 * k + 1];
    }
    return Cn;
  }

  // Döner: merkezler, SSE, FE (atama geçişi sayısı), moves (merkezlerin gerçekten hareket ettiği
  // iterasyon sayısı; son geçiş yalnızca değişiklik olmadığını doğrular), hist (her iterasyondaki merkezler).
  function kmeans(P, C0, K, maxIter) {
    maxIter = maxIter || 500;
    var C = Float64Array.from(C0), hist = [Float64Array.from(C)], fe = 0;
    while (fe < maxIter) {
      var Cn = lloydUpdate(P, C, K), diff = 0;
      fe++;
      for (var d = 0; d < 2 * K; d++) diff = Math.max(diff, Math.abs(Cn[d] - C[d]));
      C = Cn;
      hist.push(Float64Array.from(C));
      if (diff <= 1e-12) break;
    }
    return { C: C, sse: sse(P, C, K), fe: fe, moves: hist.length - 2, hist: hist };
  }

  // k-means++ seeding (Arthur ve Vassilvitskii 2007)
  function kmeansPP(P, K, rnd) {
    var n = P.n, C = new Float64Array(2 * K), d2 = new Float64Array(n), i, k;
    var first = rnd.int(n);
    C[0] = P.x[first]; C[1] = P.y[first];
    for (i = 0; i < n; i++) d2[i] = sq(P.x[i] - C[0], P.y[i] - C[1]);
    for (k = 1; k < K; k++) {
      var sum = 0;
      for (i = 0; i < n; i++) sum += d2[i];
      var pick = n - 1;
      if (sum > 0) {
        var r = rnd() * sum;
        for (i = 0; i < n; i++) { r -= d2[i]; if (r < 0) { pick = i; break; } }
      } else pick = rnd.int(n);
      C[2 * k] = P.x[pick]; C[2 * k + 1] = P.y[pick];
      for (i = 0; i < n; i++) d2[i] = Math.min(d2[i], sq(P.x[i] - C[2 * k], P.y[i] - C[2 * k + 1]));
    }
    return C;
  }

  // Rastgele başlangıç (Forgy): veriden K farklı nokta
  function forgy(P, K, rnd) {
    var C = new Float64Array(2 * K), used = {};
    for (var k = 0; k < K; k++) {
      var i, guard = 0;
      do { i = rnd.int(P.n); } while (used[i] && ++guard < 50);
      used[i] = 1;
      C[2 * k] = P.x[i]; C[2 * k + 1] = P.y[i];
    }
    return C;
  }

  function sq(a, b) { return a * a + b * b; }

  // Referans optimum: çok sayıda k-means++ başlangıcı + Lloyd (yıldızlar ve bal puanı için)
  function reference(P, K, restarts, seed) {
    var rnd = makeRng(seed || 7), best = null;
    for (var r = 0; r < (restarts || 60); r++) {
      var res = kmeans(P, kmeansPP(P, K, rnd), K, 300);
      if (!best || res.sse < best.sse) best = res;
    }
    return { C: best.C, sse: best.sse };
  }

  // k-means multi-start: aynı FE bütçesiyle (seeding ≈ 1 FE + her Lloyd geçişi 1 FE)
  function kmeansMulti(P, K, budget, seed) {
    var rnd = makeRng(seed), used = 0, runs = [], best = Infinity;
    while (used + 2 <= budget) { // seeding + en az bir Lloyd geçişi sığmalı: bütçe asla aşılmaz
      var C0 = kmeansPP(P, K, rnd);
      used += 1;
      var res = kmeans(P, C0, K, budget - used);
      used += res.fe;
      best = Math.min(best, res.sse);
      runs.push({ C0: C0, res: res, feEnd: used, best: best });
    }
    return { runs: runs, fe: used, best: best };
  }

  /* ---------------------------------------------------------------- Artificial Bee Colony */
  function ABC(P, K, opt) {
    opt = opt || {};
    this.P = P; this.K = K; this.D = 2 * K;
    this.SN = opt.SN || 10;
    this.limit = opt.limit || 60;
    this.maxFE = opt.maxFE || 6000;
    this.seed = (opt.seed === undefined ? (Math.random() * 4294967296) >>> 0 : opt.seed);
    this.rnd = makeRng(this.seed);
    var b = opt.bounds || bounds(P);
    this.lo = new Float64Array(this.D); this.hi = new Float64Array(this.D);
    for (var k = 0; k < K; k++) {
      this.lo[2 * k] = b.xmin; this.hi[2 * k] = b.xmax;
      this.lo[2 * k + 1] = b.ymin; this.hi[2 * k + 1] = b.ymax;
    }
    this.foods = new Array(this.SN);       // her food source: K merkezlik bir çözüm (Float64Array)
    this.fv = new Float64Array(this.SN);   // SSE değerleri
    this.trial = new Int32Array(this.SN);  // iyileşmeyen deneme sayacı
    this.prob = new Float64Array(this.SN); // onlooker olasılıkları p_i
    this.fe = 0; this.cycle = 0; this.scouts = 0;
    this.phase = 'init'; this.idx = 0;
    this.best = null; this.bestF = Infinity;
    this.curve = [];                       // [fe, en iyi SSE] (yalnızca iyileşmelerde)
    this.done = false;
    for (var i = 0; i < this.SN; i++) this.prob[i] = 1 / this.SN;
  }

  ABC.prototype.evaluate = function (v) { this.fe++; return sse(this.P, v, this.K); };

  ABC.prototype.randomFood = function () {
    var v = new Float64Array(this.D);
    for (var d = 0; d < this.D; d++) v[d] = this.lo[d] + this.rnd() * (this.hi[d] - this.lo[d]);
    return v;
  };

  ABC.prototype.noteBest = function (v, f, ev) {
    if (f < this.bestF) {
      this.bestF = f; this.best = v;
      this.curve.push([this.fe, f]);
      ev.newBest = true;
    }
    ev.bestF = this.bestF;
  };

  // Eq. 4: fit = 1 / (1 + f);  Eq. 5: p_i = fit_i / Σ fit_n
  ABC.prototype.computeProb = function () {
    var s = 0, i, fit = new Float64Array(this.SN);
    for (i = 0; i < this.SN; i++) { fit[i] = 1 / (1 + this.fv[i]); s += fit[i]; }
    for (i = 0; i < this.SN; i++) this.prob[i] = fit[i] / s;
  };

  ABC.prototype.roulette = function () {
    var r = this.rnd(), acc = 0;
    for (var i = 0; i < this.SN; i++) { acc += this.prob[i]; if (r < acc) return i; }
    return this.SN - 1;
  };

  // Eq. 6: v_ij = x_ij + φ_ij (x_ij − x_kj); yalnızca bir boyut (j) değişir; greedy selection.
  ABC.prototype.tryNeighbor = function (i, type) {
    var j = this.rnd.int(this.D);
    var k = this.rnd.int(this.SN - 1);
    if (k >= i) k++;
    var phi = this.rnd() * 2 - 1;
    var x = this.foods[i], v = Float64Array.from(x);
    v[j] = Math.min(this.hi[j], Math.max(this.lo[j], x[j] + phi * (x[j] - this.foods[k][j])));
    var fOld = this.fv[i], f = this.evaluate(v), accepted = f <= fOld;
    var ev = {
      type: type, i: i, k: k, j: j, center: j >> 1, axis: j & 1, phi: phi,
      from: x[j], to: v[j], prev: x, cand: v, fOld: fOld, fNew: f, accepted: accepted,
      fe: this.fe, cycle: this.cycle
    };
    if (accepted) { this.foods[i] = v; this.fv[i] = f; this.trial[i] = 0; }
    else this.trial[i]++;
    ev.trial = this.trial[i];
    ev.food = this.foods[i];
    this.noteBest(v, f, ev);
    return ev;
  };

  // Tam olarak 1 FE yapar ve olayı döndürür; bütçe bittiyse null.
  ABC.prototype.step = function () {
    for (;;) {
      if (this.done) return null;
      if (this.fe >= this.maxFE) { this.done = true; this.phase = 'done'; return null; }
      var ev, i;
      if (this.phase === 'init') {
        i = this.idx;
        var v0 = this.randomFood(), f0 = this.evaluate(v0);
        this.foods[i] = v0; this.fv[i] = f0; this.trial[i] = 0;
        ev = { type: 'init', i: i, food: v0, fNew: f0, fe: this.fe, cycle: 0, trial: 0 };
        this.noteBest(v0, f0, ev);
        if (++this.idx >= this.SN) { this.computeProb(); this.phase = 'employed'; this.idx = 0; this.cycle = 1; }
        return ev;
      }
      if (this.phase === 'employed') {
        ev = this.tryNeighbor(this.idx, 'employed');
        if (++this.idx >= this.SN) { this.computeProb(); this.phase = 'onlooker'; this.idx = 0; }
        return ev;
      }
      if (this.phase === 'onlooker') {
        i = this.roulette();
        var p = this.prob[i];
        ev = this.tryNeighbor(i, 'onlooker');
        ev.bee = this.idx; ev.p = p;
        if (++this.idx >= this.SN) { this.phase = 'scout'; this.idx = 0; }
        return ev;
      }
      if (this.phase === 'scout') {
        // cycle başına en fazla 1 scout: en büyük trial değerine sahip kaynak
        i = 0;
        for (var s = 1; s < this.SN; s++) if (this.trial[s] > this.trial[i]) i = s;
        var cyc = this.cycle;
        this.phase = 'employed'; this.idx = 0; this.cycle++;
        if (this.trial[i] >= this.limit) {
          var old = this.foods[i], tBefore = this.trial[i], v1 = this.randomFood(), f1 = this.evaluate(v1);
          this.foods[i] = v1; this.fv[i] = f1; this.trial[i] = 0; this.scouts++;
          ev = { type: 'scout', i: i, old: old, food: v1, fNew: f1, trialBefore: tBefore, fe: this.fe, cycle: cyc, trial: 0 };
          this.noteBest(v1, f1, ev);
          return ev;
        }
        continue; // scout gerekmedi: FE harcamadan sonraki cycle'a geç
      }
      return null;
    }
  };

  ABC.prototype.run = function () {
    var ev, n = 0;
    while ((ev = this.step())) n++;
    return n;
  };

  /* ---------------------------------------------------------------- yardımcılar */
  // Yeni merkezleri, ekranda duran merkezlere en kısa toplam yer değiştirmeyle eşle (renkler sabit kalsın).
  function matchOrder(prev, next, K) {
    var perm = [], best = null, bestCost = Infinity, used = new Array(K);
    if (K > 7) { // büyük K için açgözlü eşleme
      for (var a = 0; a < K; a++) {
        var bj = -1, bc = Infinity;
        for (var b = 0; b < K; b++) if (!used[b]) {
          var c = sq(prev[2 * a] - next[2 * b], prev[2 * a + 1] - next[2 * b + 1]);
          if (c < bc) { bc = c; bj = b; }
        }
        used[bj] = true; perm.push(bj);
      }
      return perm;
    }
    (function rec(a, cost) {
      if (cost >= bestCost) return;
      if (a === K) { bestCost = cost; best = perm.slice(); return; }
      for (var b = 0; b < K; b++) if (!used[b]) {
        used[b] = true; perm.push(b);
        rec(a + 1, cost + sq(prev[2 * a] - next[2 * b], prev[2 * a + 1] - next[2 * b + 1]));
        perm.pop(); used[b] = false;
      }
    })(0, 0);
    return best;
  }

  function reorder(C, perm) {
    var out = new Float64Array(C.length);
    for (var a = 0; a < perm.length; a++) { out[2 * a] = C[2 * perm[a]]; out[2 * a + 1] = C[2 * perm[a] + 1]; }
    return out;
  }

  // Bal puanı (0–100): optimuma oranın karekökü; çocuk için daha duyarlı bir ölçek.
  function honey(ref, f) {
    if (!(f > 0) || !(ref > 0)) return f === 0 ? 100 : 0;
    return Math.max(0, Math.min(100, 100 * Math.sqrt(ref / f)));
  }

  function stars(h) { return h >= 97 ? 3 : h >= 85 ? 2 : h >= 60 ? 1 : 0; }

  return {
    makeRng: makeRng, makePoints: makePoints, blobs: blobs, bounds: bounds,
    sse: sse, assign: assign, lloydUpdate: lloydUpdate, kmeans: kmeans, kmeansPP: kmeansPP,
    forgy: forgy, reference: reference, kmeansMulti: kmeansMulti, ABC: ABC,
    matchOrder: matchOrder, reorder: reorder, honey: honey, stars: stars
  };
}));
