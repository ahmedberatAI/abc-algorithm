/* Motor testleri: node tests/engine.test.js (bağımlılık yok) */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const DATA = new Function(fs.readFileSync(path.join(root, 'js/data.js'), 'utf8') + '; return DATA;')();
const E = require(path.join(root, 'js/engine.js'));
const LEVELS = require(path.join(root, 'js/levels.js'))(E, DATA);

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  ok  ' + name);
}

const trap = E.makePoints(DATA.TRAP);

test('veri: sunumdaki 3 küme 300 nokta, Iris 150 çiçek', () => {
  assert.strictEqual(trap.n, 300);
  assert.strictEqual(DATA.IRIS.length, 300);
  assert.strictEqual(DATA.IRIS_SPECIES.length, 150);
});

test('sse: kaba kuvvet hesabıyla aynı', () => {
  const C = [1, 2, 8, -1, 9, 7];
  let s = 0;
  for (let i = 0; i < trap.n; i++) {
    let b = Infinity;
    for (let k = 0; k < 3; k++) b = Math.min(b, (trap.x[i] - C[2 * k]) ** 2 + (trap.y[i] - C[2 * k + 1]) ** 2);
    s += b;
  }
  assert.ok(Math.abs(E.sse(trap, C, 3) - s) < 1e-9);
});

test('k-means tuzağı: (−3,0) (3,0) (6,3) başlangıcı 6 adımda SSE 2122,5 değerinde durur (sunumla aynı)', () => {
  const km = E.kmeans(trap, [-3, 0, 3, 0, 6, 3], 3, 500);
  assert.strictEqual(km.moves, 6);
  assert.strictEqual(km.fe, 7); // son atama geçişi yalnızca değişiklik olmadığını doğrular
  assert.strictEqual(km.sse.toFixed(1), '2122.5');
});

test('referans optimum: 362,6 (sunumla aynı)', () => {
  assert.strictEqual(E.reference(trap, 3, 40, 7).sse.toFixed(1), '362.6');
});

test('ABC: her step() tam 1 FE, bütçe tam doluyor, FE ≤ SN + (2·SN + 1)·cycle', () => {
  const abc = new E.ABC(trap, 3, { SN: 10, limit: 60, maxFE: 6000, seed: 3 });
  let events = 0, scouts = 0, lastFe = 0, ev;
  while ((ev = abc.step())) {
    events++;
    assert.strictEqual(ev.fe, lastFe + 1);
    lastFe = ev.fe;
    if (ev.type === 'scout') scouts++;
  }
  assert.strictEqual(abc.fe, 6000);
  assert.strictEqual(events, 6000);
  assert.strictEqual(abc.scouts, scouts);
  assert.ok(abc.fe <= abc.SN + (2 * abc.SN + 1) * abc.cycle);
  assert.ok(scouts <= abc.cycle);
});

test('ABC: cycle düzeni initialization → employed → onlooker → scout', () => {
  const abc = new E.ABC(trap, 3, { SN: 5, limit: 3, maxFE: 400, seed: 9 });
  const types = [];
  let ev;
  while ((ev = abc.step())) types.push(ev.type);
  assert.deepStrictEqual(types.slice(0, 5), Array(5).fill('init'));
  assert.deepStrictEqual(types.slice(5, 10), Array(5).fill('employed'));
  assert.deepStrictEqual(types.slice(10, 15), Array(5).fill('onlooker'));
  for (let i = 1; i < types.length; i++) if (types[i] === 'scout') assert.strictEqual(types[i - 1], 'onlooker');
  assert.ok(types.includes('scout'));
});

test('ABC: greedy selection ve trial sayacı tutarlı, en iyi değer hiç kötüleşmiyor', () => {
  const abc = new E.ABC(trap, 3, { SN: 10, limit: 40, maxFE: 3000, seed: 11 });
  let ev, best = Infinity;
  while ((ev = abc.step())) {
    if (ev.type === 'employed' || ev.type === 'onlooker') {
      assert.strictEqual(ev.accepted, ev.fNew <= ev.fOld);
      if (ev.accepted) assert.strictEqual(ev.trial, 0);
      let changed = 0;
      for (let d = 0; d < ev.cand.length; d++) if (ev.cand[d] !== ev.prev[d]) changed++;
      assert.ok(changed <= 1, 'Eq. 6 yalnızca bir boyutu değiştirir');
      assert.notStrictEqual(ev.k, ev.i);
    }
    assert.ok(abc.bestF <= best);
    best = abc.bestF;
    for (let i = 0; i < abc.SN; i++) if (abc.foods[i]) assert.ok(Math.abs(E.sse(trap, abc.foods[i], 3) - abc.fv[i]) < 1e-6);
  }
});

test('ABC: tüm seviyelerde 20 tohumun hepsinde bal ≥ 99 (bilinen en iyiye göre)', () => {
  for (const L of LEVELS) {
    const P = L.make(), ref = E.reference(P, L.K, 60, 7).sse;
    for (let s = 1; s <= 20; s++) {
      const abc = new E.ABC(P, L.K, { SN: 10, limit: 60, maxFE: L.maxFE, seed: s });
      abc.run();
      assert.ok(E.honey(ref, abc.bestF) >= 99, L.id + ' seed ' + s + ' bal ' + E.honey(ref, abc.bestF));
    }
  }
});

test('seviye tuzakları gerçekten local minimum (bal < 70)', () => {
  for (const L of LEVELS) {
    if (!L.trap) continue;
    const P = L.make(), ref = E.reference(P, L.K, 60, 7).sse, km = E.kmeans(P, L.trap, L.K, 500);
    assert.ok(E.honey(ref, km.sse) < 70, L.id + ' tuzak bal ' + E.honey(ref, km.sse));
  }
});

test('k-means multi-start bütçeyi aşmıyor ve aynı tohumla aynı sonucu veriyor', () => {
  for (let B = 2; B <= 600; B += 7) for (let s = 1; s <= 3; s++) assert.ok(E.kmeansMulti(trap, 3, B, s).fe <= B, 'bütçe ' + B);
  const a = E.kmeansMulti(trap, 3, 2000, 4), b = E.kmeansMulti(trap, 3, 2000, 4);
  assert.ok(a.fe <= 2000);
  assert.strictEqual(a.best, b.best);
  assert.strictEqual(a.best.toFixed(1), '362.6');
});

test('matchOrder: en kısa toplam yer değiştirmeli eşleme', () => {
  const prev = [0, 0, 10, 0, 10, 6], next = [10.2, 6.1, 0.1, 0, 9.9, 0];
  assert.deepStrictEqual(E.matchOrder(prev, next, 3), [1, 2, 0]);
});

test('bal ve yıldız ölçeği', () => {
  assert.strictEqual(E.honey(100, 100), 100);
  assert.ok(Math.abs(E.honey(362.58, 2122.48) - 41.3) < 0.1);
  assert.strictEqual(E.stars(97), 3);
  assert.strictEqual(E.stars(85), 2);
  assert.strictEqual(E.stars(60), 1);
  assert.strictEqual(E.stars(59.9), 0);
});

console.log(passed + ' test geçti.');
