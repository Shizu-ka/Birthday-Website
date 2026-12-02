/* js/core/room.js · BDAY.room: light cues, the string lights, the scene-change dimmer (SPEC 6.5.7)
   The only writer of the --l-* levels and of the moon, candle, spill and spot pool variables. */
(function (BDAY) {
  'use strict';
  var KEYS = ['moon', 'warm', 'festoon', 'candle', 'spill', 'spot'];
  var CUES = {
    dark: { moon: 0.95, warm: 0, festoon: 0, candle: 0, spill: 0, spot: 0 },
    warm: { moon: 0.25, warm: 1, festoon: 1, candle: 0, spill: 0, spot: 0 },
    house: { moon: 0.25, warm: 0.35, festoon: 0.5, candle: 0, spill: 0, spot: 0 },
    candle: { moon: 0.12, warm: 0, festoon: 0, candle: 1, spill: 0, spot: 0 },
    black: { moon: 0, warm: 0, festoon: 0, candle: 0, spill: 0, spot: 0 },
    sign: { moon: 0.1, warm: 0, festoon: 0, candle: 0, spill: 1, spot: 0 },
    spot: { moon: 0.1, warm: 0, festoon: 0, candle: 0, spill: 0.3, spot: 1 },
    ghost: { moon: 0.3, warm: 0, festoon: 0, candle: 0, spill: 0, spot: 0.55 }
  };
  var levels = { moon: 0.95, warm: 0, festoon: 0, candle: 0, spill: 0, spot: 0 };
  var roomEl = null, fest = null, dimmer = null, shiftTimer = 0, flickTimer = 0, cueToken = 0;

  function sc() { return BDAY.clock.scale; }
  function defaultMs() { return BDAY.env.reducedMotion ? 200 : 1600; }
  function apply(next, ms) {
    var real = Math.max(0, Math.round(ms * sc())), root = document.documentElement, token = ++cueToken;
    [roomEl, fest].forEach(function (n) { if (n) n.style.setProperty('--t-light', real + 'ms'); });
    if (roomEl && real > 0) {
      roomEl.classList.add('is-shifting');
      if (shiftTimer) BDAY.clock.cancel(shiftTimer);
      shiftTimer = BDAY.clock.after(ms, function () { shiftTimer = 0; roomEl.classList.remove('is-shifting'); });
    }
    KEYS.forEach(function (k) {
      if (typeof next[k] !== 'number' || !isFinite(next[k])) return;
      levels[k] = BDAY.util.clamp(next[k], 0, 1);
      root.style.setProperty('--l-' + k, String(Math.round(levels[k] * 1000) / 1000));
    });
    return ms > 0 ? BDAY.clock.wait(ms).then(function () { return token === cueToken; }) : Promise.resolve(true);
  }
  function msOf(o, d) { return o && o.ms != null && isFinite(o.ms) ? Math.max(0, +o.ms) : d; }

  /* ---- the festoon: one sagging wire under the chrome, a bulb every 30–34 px (phone)
     or 90–110 px (desktop); unlit glass + glints follow the moon, .lit follows --l-festoon ---- */
  function drawFestoon() {
    if (!fest) return;
    var S = BDAY.util.svg, W = Math.max(1, window.innerWidth || fest.clientWidth || 390);
    var wide = W >= 760, gap = wide ? 100 : 32, n = Math.max(3, Math.round(W / gap));
    var y0 = wide ? 56 : 52, sag = wide ? Math.min(40, W * 0.022) : 15, s = wide ? 1.45 : 1, rnd = BDAY.util.rng(11);
    while (fest.firstChild) fest.removeChild(fest.firstChild);
    var defs = S('defs', null, S('radialGradient', { id: 'festoon-glow' },
      S('stop', { offset: '0', 'stop-color': '#FFE7BF', 'stop-opacity': '.9' }),
      S('stop', { offset: '.32', 'stop-color': '#FFB25B', 'stop-opacity': '.42' }),
      S('stop', { offset: '1', 'stop-color': '#FFB25B', 'stop-opacity': '0' })));
    var yAt = function (x) { var t = (x + 8) / (W + 16); return y0 + 4 * sag * t * (1 - t); };
    fest.appendChild(defs);
    fest.appendChild(S('path', { class: 'wire', d: 'M-8 ' + y0 + ' Q' + (W / 2) + ' ' + (y0 + 2 * sag) + ' ' + (W + 8) + ' ' + y0 }));
    for (var i = 0; i < n; i++) {
      var x = (i + 0.5) * W / n, y = yAt(x), tilt = (rnd() - 0.5) * 14, d = (x / W) * 0.9 + (rnd() - 0.5) * 0.12;
      var cy = y + 2 + 4 * s + 5.4 * s, rx = 3.6 * s, ry = 5.4 * s;
      fest.appendChild(S('g', { class: 'bulb', transform: 'rotate(' + tilt.toFixed(1) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')' },
        S('rect', { class: 'cap', x: (x - 2.4 * s).toFixed(1), y: y.toFixed(1), width: (4.8 * s).toFixed(1), height: (4.6 * s).toFixed(1), rx: '1' }),
        S('ellipse', { class: 'glass', cx: x.toFixed(1), cy: cy.toFixed(1), rx: rx.toFixed(1), ry: ry.toFixed(1) }),
        S('g', { class: 'lit', style: '--d:' + Math.max(0, d * sc()).toFixed(3) + 's' },
          S('circle', { class: 'glow', cx: x.toFixed(1), cy: cy.toFixed(1), r: (15 * s).toFixed(1), fill: 'url(#festoon-glow)' }),
          S('ellipse', { cx: x.toFixed(1), cy: cy.toFixed(1), rx: rx.toFixed(1), ry: ry.toFixed(1), fill: '#FFE3AE' })),
        S('ellipse', { class: 'glint', cx: (x - rx * 0.38).toFixed(1), cy: (cy - ry * 0.3).toFixed(1), rx: (0.9 * s).toFixed(1), ry: (1.7 * s).toFixed(1) })));
    }
  }

  BDAY.room = {
    CUES: CUES,
    init: function () {
      roomEl = document.querySelector('.room');
      fest = document.querySelector('svg.festoon');
      dimmer = document.querySelector('.dimmer');
      drawFestoon();
      apply(CUES.dark, 0);
      BDAY.on('resize', drawFestoon);
    },
    cue: function (name, o) {
      var c = CUES[name];
      if (!c) return Promise.resolve(false);
      return apply(c, msOf(o, defaultMs()));
    },
    blend: function (a, b, k, o) {
      var A = CUES[a], B = CUES[b], next = {};
      if (!A || !B) return Promise.resolve(false);
      k = BDAY.util.clamp(+k || 0, 0, 1);
      KEYS.forEach(function (key) { next[key] = BDAY.util.lerp(A[key], B[key], k); });
      return apply(next, msOf(o, 300));
    },
    set: function (lv, o) { return apply(lv && typeof lv === 'object' ? lv : {}, msOf(o, defaultMs())); },
    levels: function () { var out = {}; KEYS.forEach(function (k) { out[k] = levels[k]; }); return out; },
    place: function (o) {
      if (!o || typeof o !== 'object') return;
      var root = document.documentElement;
      var put = function (pool, keys) {
        var v = o[pool];
        if (!v || typeof v !== 'object') return;
        keys.forEach(function (k) {
          if (v[k] == null) return;
          var val = typeof v[k] === 'number' ? (isFinite(v[k]) ? Math.round(v[k] * 10) / 10 + 'px' : null) : String(v[k]);
          if (val) root.style.setProperty('--' + pool + '-' + k, val);
        });
      };
      put('moon', ['x', 'y', 'w', 'h']);
      put('candle', ['x', 'y', 'r']);
      put('spill', ['x', 'y', 'rx', 'ry']);
      put('spot', ['x', 'y', 'r']);
    },
    festoon: {
      flickerOn: function () {
        if (!fest) return Promise.resolve();
        if (flickTimer) { BDAY.clock.cancel(flickTimer); flickTimer = 0; }
        if (BDAY.env.reducedMotion) { fest.classList.remove('is-flicker'); return BDAY.clock.wait(200); }
        fest.classList.remove('is-flicker');
        void fest.getBoundingClientRect();
        fest.classList.add('is-flicker');
        return new Promise(function (resolve) {
          flickTimer = BDAY.clock.after(1400, function () { flickTimer = 0; fest.classList.remove('is-flicker'); resolve(); });
        });
      },
      reset: function () {
        if (flickTimer) { BDAY.clock.cancel(flickTimer); flickTimer = 0; }
        if (fest) fest.classList.remove('is-flicker');
      }
    },
    /* the director only: the dip's half-blackout */
    dim: function (on, o) {
      var ms = msOf(o, BDAY.env.reducedMotion ? 120 : 300);
      if (!dimmer) return Promise.resolve();
      dimmer.style.transitionDuration = Math.round(ms * sc()) + 'ms';
      dimmer.classList.toggle('is-on', !!on);
      return BDAY.clock.wait(ms);
    }
  };
})(window.BDAY = window.BDAY || {});
