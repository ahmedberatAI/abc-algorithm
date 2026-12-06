/* Arı Kolonisi: küçük ses efektleri (WebAudio ile sentezlenir, dosya yok) ve isteğe bağlı sesli anlatım. */
(function (root) {
  'use strict';
  var ctx = null, master = null, buzzGain = null, last = {};
  var S = { on: true, voice: false };

  function ac() {
    if (!S.on) return null;
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function throttle(name, ms) {
    var now = performance.now();
    if (last[name] && now - last[name] < ms) return false;
    last[name] = now;
    return true;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    var c = ac();
    if (!c) return;
    var t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function noise(dur, f0, f1, vol) {
    var c = ac();
    if (!c) return;
    var n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime;
    src.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.value = vol || 0.25;
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0);
  }

  S.pop = function () { tone(520, 0.12, 'sine', 0.22, 880); };
  S.drop = function () { tone(700, 0.14, 'triangle', 0.2, 380); };
  S.tick = function () { if (throttle('tick', 60)) tone(1250, 0.05, 'square', 0.04); };
  S.ok = function () { tone(660, 0.12, 'sine', 0.18); tone(990, 0.16, 'sine', 0.16, null, 0.08); };
  S.no = function () { tone(220, 0.16, 'triangle', 0.14, 160); };
  S.best = function () {
    if (!throttle('best', 220)) return;
    tone(1046, 0.18, 'sine', 0.12); tone(1568, 0.22, 'sine', 0.08, null, 0.06);
  };
  S.scout = function () { if (throttle('scout', 300)) noise(0.45, 400, 2400, 0.18); };
  S.star = function (i) { tone([784, 988, 1175][i] || 1175, 0.3, 'triangle', 0.2); tone(([784, 988, 1175][i] || 1175) * 2, 0.25, 'sine', 0.06, null, 0.03); };
  S.win = function () {
    [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.28, 'triangle', 0.16, null, i * 0.11); });
    tone(1318, 0.5, 'sine', 0.1, null, 0.46);
  };
  S.lose = function () { [392, 330, 262].forEach(function (f, i) { tone(f, 0.26, 'triangle', 0.14, null, i * 0.14); }); };
  S.click = function () { tone(880, 0.06, 'sine', 0.12, 1200); };

  // Arılar çalışırken çok hafif bir vızıltı
  S.buzz = function (level) {
    var c = ctx;
    if (!S.on || !c) { if (buzzGain && c) buzzGain.gain.setTargetAtTime(0, c.currentTime, 0.1); return; }
    if (!buzzGain) {
      var o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), lp = c.createBiquadFilter();
      buzzGain = c.createGain(); buzzGain.gain.value = 0;
      o.type = 'sawtooth'; o.frequency.value = 196;
      lfo.frequency.value = 23; lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency);
      lp.type = 'lowpass'; lp.frequency.value = 700;
      o.connect(lp); lp.connect(buzzGain); buzzGain.connect(master);
      o.start(); lfo.start();
    }
    buzzGain.gain.setTargetAtTime(0.022 * Math.max(0, Math.min(1, level)), c.currentTime, 0.15);
  };

  S.setOn = function (v) { S.on = v; if (!v) S.buzz(0); if (!v && root.speechSynthesis) root.speechSynthesis.cancel(); };

  // Sesli anlatım (tarayıcıda Türkçe ses varsa)
  var trVoice = null;
  function pickVoice() {
    if (!root.speechSynthesis) return;
    var vs = root.speechSynthesis.getVoices();
    trVoice = vs.filter(function (v) { return /^tr/i.test(v.lang); })[0] || null;
  }
  if (root.speechSynthesis) { pickVoice(); root.speechSynthesis.onvoiceschanged = pickVoice; }
  S.canSpeak = function () { return !!(root.speechSynthesis && trVoice); };
  S.say = function (text) {
    if (!S.voice || !S.on || !root.speechSynthesis || !trVoice) return;
    root.speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(text.replace(/[^\p{L}\p{N}\s.,!?'’-]/gu, ' '));
    u.voice = trVoice; u.lang = trVoice.lang; u.rate = 1.0; u.pitch = 1.25;
    root.speechSynthesis.speak(u);
  };

  root.Sfx = S;
}(typeof self !== 'undefined' ? self : this));
