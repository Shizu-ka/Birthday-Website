/* js/scenes/cake.js · scene 4 `cake`: strike a match, light the candles, make a wish (SPEC 2.4, 7.4 · WP3).
   Owns .shot-table__cake (the cake, its candles, flames, matchbox and match) and the cake dock.
   Every gesture ends in a button's own click: the matchbox (tap or a 60 px swipe) triggers
   strike-match, the carried flame and taps on the cake trigger light-candle, the hold tape is
   driven by BDAY.ui.hold and a plain click completes it. Light: the cake art is drawn twice, a
   midnight silhouette under a lit copy whose opacity follows the room (--l-*) and its own flames. */
(function (BDAY) {
  'use strict';
  /* ---- geometry, in cake units: the cake body is 200 units wide (= the slot's width), the art
     box is 248 × 248 units centred on it (the plate overhangs the slot by 12 % on each side) ---- */
  var VB = '-124 0 248 248', UW = 200, UH = 248, TOP_Y = 90, TOP_RX = 100, TOP_RY = 15;
  var PLAIN_H = 56, WICK = 5.5, FLAME_W = 14, FLAME_H = 27, MFLAME_W = 9, MFLAME_H = 17;
  var LIFT = 28, CATCH = 18;                     // the carried flame sits 28 px above the finger; wicks within 18 px catch
  var STAND_RX = 48, FOOT_Y = 234;               // the stand's foot, where the matchbox stands beside it
  var WICK_FRESH = '#EFE3CF', WICK_BURNT = '#1D1416', HEAD = '#B8333F', HEAD_BURNT = '#2B1D1A';
  var FLAME_D = 'M10 .5C12.2 8.6 18.6 16.4 18.6 26.6 18.6 34.2 14.8 39.5 10 39.5S1.4 34.2 1.4 26.6C1.4 16.4 7.8 8.6 10 .5Z';
  var FAM = "'Bungee Hairline', 'Helvetica Neue', Roboto, 'Segoe UI', sans-serif";

  var C = null, U = null, S = null;              // ctx, BDAY.util, BDAY.util.svg
  var R = {};                                    // elements
  var cands = [], N = 0, nLit = 0, digits = 'none';
  var gone = false, struck = false, done = false, offerMic = false;
  var queue = [], cur = -1, qtok = 0, homeId = 0, idleTok = 0, longerId = 0, outTok = 0;
  var holder = null, kHold = 0, kMic = 0, lastK = 0, back = 'wish', leaning = false;
  var carry = { id: null, sx: 0, sy: 0, moved: false, onCake: false };
  var G = { w: 0, h: 0, u: 1, mbW: 88, mbH: 64, artW: 88, held: { x: 0, y: 0 }, lying: { x: 0, y: 0 } };
  var mT = { x: 0, y: 0 }, fitM = 0;

  function f(n) { return (Math.round(n * 10) / 10).toString(); }
  function tok(name, d) { var v = U.token(name); return v || d; }
  function reduced() { return !!BDAY.env.reducedMotion; }
  function safe(fn) { try { fn(); } catch (err) { U.fault('scene:cake', err); } }   // callbacks ctx does not wrap (observer, font promise)
  function sc() { return BDAY.clock.scale; }
  function cueMs() { return reduced() ? 200 : 1600; }
  function beatMs() {
    var b = BDAY.cfg && BDAY.cfg.music && BDAY.cfg.music.beat;
    return (typeof b === 'number' && b >= 0.3 && b <= 1.2 ? b : 0.673) * 1000;
  }
  function px(x) { return Math.round(x * 10) / 10 + 'px'; }
  function pctX(xu) { return f((xu + UW / 2) / UW * 100) + '%'; }
  function pctY(yu) { return f(yu / UH * 100) + '%'; }
  function pctW(wu) { return f(wu / UW * 100) + '%'; }   // margins and widths are % of the slot's width
  function yTop(x) { return TOP_Y + TOP_RY * Math.sqrt(Math.max(0, 1 - (x / TOP_RX) * (x / TOP_RX))); }

  /* ---- the static art (physical materials only: sponge, frosting, glaze, wax, china, wood) ---- */
  function glazePath() {
    var r = U.rng(5), d = 'M-100 ' + TOP_Y + 'L-100 ' + f(yTop(-100) + 5), x = -100;
    var yb = function (v) { return yTop(v) + 5; };
    while (x < 100) {
      var x1 = Math.min(100, x + 5 + r() * 7);
      if (r() < 0.74 && x > -99 && x1 < 99) {
        var mid = (x + x1) / 2, face = Math.sqrt(Math.max(0, 1 - (mid / 100) * (mid / 100)));
        var depth = (6 + r() * (r() < 0.3 ? 34 : 18)) * (0.35 + 0.65 * face);
        d += 'C' + f(x) + ' ' + f(yb(x) + depth) + ' ' + f(x1) + ' ' + f(yb(x1) + depth) + ' ' + f(x1) + ' ' + f(yb(x1));
      } else d += 'L' + f(x1) + ' ' + f(yb(x1));
      x = x1;
    }
    return d + 'L100 ' + TOP_Y + 'Z';
  }
  function pearls() {
    var out = '';
    for (var i = 0; i <= 16; i++) {
      var x = -96 + i * 12, y = 178 + TOP_RY * Math.sqrt(1 - (x / 100) * (x / 100)) + 0.5, r = 4.3 + 1.1 * (1 - Math.abs(x) / 100);
      out += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(r) + '"/>';
    }
    return out;
  }
  function artMarkup() {
    var pink = tok('--c-surprise', '#E8577B'), frost = tok('--c-frosting', '#F6DDB8');
    return '<defs>' +
      '<linearGradient id="cake-side" x1="0" x2="1"><stop offset="0" stop-color="#3E1D20"/><stop offset=".15" stop-color="#97563F"/>' +
        '<stop offset=".5" stop-color="#E3A27A"/><stop offset=".85" stop-color="#97563F"/><stop offset="1" stop-color="#3E1D20"/></linearGradient>' +
      '<linearGradient id="cake-side-v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFD9A6" stop-opacity=".36"/>' +
        '<stop offset=".38" stop-color="#FFD9A6" stop-opacity="0"/><stop offset="1" stop-color="#1A0D10" stop-opacity=".38"/></linearGradient>' +
      '<radialGradient id="cake-top" cx=".5" cy="-.1" r="1.1"><stop offset="0" stop-color="#FFF6E2"/><stop offset=".55" stop-color="' + frost + '"/>' +
        '<stop offset="1" stop-color="#D39A70"/></radialGradient>' +
      '<linearGradient id="cake-glaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF9AB2"/><stop offset=".35" stop-color="' + pink + '"/>' +
        '<stop offset="1" stop-color="#A8304F"/></linearGradient>' +
      '<linearGradient id="cake-plate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6E0BD"/><stop offset="1" stop-color="#A88A6C"/></linearGradient>' +
      '<linearGradient id="cake-stem" x1="0" x2="1"><stop offset="0" stop-color="#2E2024"/><stop offset=".5" stop-color="#8A6A58"/><stop offset="1" stop-color="#2E2024"/></linearGradient>' +
      '<linearGradient id="cake-round" x1="0" x2="1"><stop offset="0" stop-color="#FFF" stop-opacity=".42"/><stop offset=".3" stop-color="#FFF" stop-opacity="0"/>' +
        '<stop offset=".62" stop-color="#3A0F1C" stop-opacity="0"/><stop offset="1" stop-color="#3A0F1C" stop-opacity=".34"/></linearGradient>' +
      '<pattern id="cake-twist" width="7" height="9" patternUnits="userSpaceOnUse" patternTransform="skewY(-38)">' +
        '<rect width="7" height="9" fill="#F7E2C8"/><rect width="7" height="3.3" fill="' + pink + '"/></pattern>' +
      '<filter id="cake-soft" x="-30%" y="-200%" width="160%" height="500%"><feGaussianBlur stdDeviation="4"/></filter>' +
      '</defs>' +
      '<g id="cake-scene">' +
        '<ellipse cx="0" cy="235" rx="112" ry="5" fill="#000" opacity=".6" filter="url(#cake-soft)"/>' +
        '<path d="M-12 203L12 203 15.5 227-15.5 227Z" fill="url(#cake-stem)"/>' +
        '<ellipse cx="0" cy="227.5" rx="' + STAND_RX + '" ry="7" fill="#4A3530"/><ellipse cx="0" cy="226" rx="' + STAND_RX + '" ry="5.5" fill="#9C7F68"/>' +
        '<ellipse cx="0" cy="190" rx="122" ry="15.5" fill="#5A4038"/><ellipse cx="0" cy="187.5" rx="122" ry="14" fill="url(#cake-plate)"/>' +
        '<path d="M-100 ' + TOP_Y + 'V178A100 15 0 0 0 100 178V' + TOP_Y + 'Z" fill="url(#cake-side)"/>' +
        '<path d="M-100 ' + TOP_Y + 'V178A100 15 0 0 0 100 178V' + TOP_Y + 'Z" fill="url(#cake-side-v)"/>' +
        '<path d="M-99 94V178M99 94V178" stroke="#FFB5C4" stroke-opacity=".6" stroke-width="1.8"/>' +
        '<g fill="#F4D7B2">' + pearls() + '</g>' +
        '<path d="' + glazePath() + '" fill="url(#cake-glaze)"/>' +
        '<ellipse cx="0" cy="' + TOP_Y + '" rx="' + TOP_RX + '" ry="' + TOP_RY + '" fill="url(#cake-top)"/>' +
        '<path d="M-96 86A100 15 0 0 1 96 86" fill="none" stroke="#FFF6E2" stroke-width="2.6" stroke-linecap="round"/>' +
        '<g class="cake-candles"></g>' +
      '</g>';
  }
  var NIGHT = '<defs><filter id="cake-night" x="-10%" y="-10%" width="120%" height="120%">' +
    '<feFlood flood-color="#120C11"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs>';
  var MATCHBOX = '<svg viewBox="0 0 88 64" aria-hidden="true" focusable="false">' +
    '<path d="M14 30H80V44L74 56H8V42Z" fill="#120C11"/>' +          // its silhouette in the dark, like the cake's
    '<g class="cake-mb-lit"><ellipse cx="44" cy="57.5" rx="40" ry="3.6" fill="#000" opacity=".45"/>' +
    '<path d="M14 30H80L74 42H8Z" fill="#6A4E86"/><path d="M14 30H80L79 32H13Z" fill="#8A6CA6" opacity=".8"/>' +
    '<path d="M8 42H74V56H8Z" fill="#4C3766"/><path d="M74 42 80 30V44L74 56Z" fill="#33244A"/>' +
    '<rect x="10" y="45" width="62" height="7.5" fill="#7A4A3A"/>' +
    '<path d="M10 45.6H72" stroke="#FFB25B" stroke-width="1.3"/>' +
    '<path d="M10 49h62" stroke="#4A2A22" stroke-width=".9" stroke-dasharray="1.4 1.8"/>' +
    '<path d="M31 32H58L55 40H28Z" fill="#FFF1D6"/>' +
    '<path d="M43 32.9c2.2 2.3 2.7 4.3.7 6.3-2-.5-3.1-2.1-.7-6.3Z" fill="#E8577B"/></g></svg>';

  /* ---- candles: plain twisted candles in a gentle arc, or one number candle per digit ---- */
  function spacing(n, digit) {
    if (digit) return n > 1 ? 62 : 64;
    if (n <= 1) return 43;
    return n <= 5 ? 43 : Math.max(23, Math.min(43, 176 / (n - 1)));   // ≥ 44 px columns up to 5 on a 360 px phone, ≥ 24 px for 6–9
  }
  /* the digit's ink box and the top of its stroke, in em, measured once on a canvas (text only, never tainted) */
  function inkOf(ch, weight) {
    var c = document.createElement('canvas'), Z = 200, g = c.getContext && c.getContext('2d');
    var fb = { left: -0.3, right: 0.3, top: 0.72, tip: 0 };
    if (!g) return fb;
    c.width = c.height = 300;
    g.font = weight + ' ' + Z + 'px ' + FAM;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#000';
    g.fillText(ch, 150, 240);
    var d, minX = 300, maxX = -1, minY = 300, a = -1, b = -1;
    try { d = g.getImageData(0, 0, 300, 300).data; } catch (e) { return fb; }
    for (var y = 0; y < 300; y++) {
      for (var x = 0; x < 300; x++) {
        if (d[(y * 300 + x) * 4 + 3] < 64) continue;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) { minY = y; a = x; b = x; } else if (y === minY) { if (x < a) a = x; if (x > b) b = x; }
      }
    }
    if (maxX < 0) return fb;
    /* the wick stands on the top stroke: where the top row has two strokes (a 4's arm and stem)
       it takes the right-hand one, never the gap between them */
    var row = minY * 300, inRun = false;
    for (x = minX; x <= maxX + 1; x++) {
      var ink = x <= maxX && d[(row + x) * 4 + 3] >= 64;
      if (ink && !inRun) { inRun = true; a = x; } else if (!ink && inRun) { inRun = false; b = x - 1; }
    }
    return { left: (minX - 150) / Z, right: (maxX + 1 - 150) / Z, top: (240 - minY) / Z, tip: ((a + b + 1) / 2 - 150) / Z };
  }
  function geometry() {
    var list = BDAY.cfg.candles || [], n = list.length, isDigit = n > 0 && list[0].kind === 'digit';
    var s = spacing(n, isDigit), out = [], weight = digits === 'tube' ? 400 : 700, F = 76, inks = [];
    if (isDigit) {
      var maxTop = 0, maxW = 0;
      inks = list.map(function (c) { var m = inkOf(c.digit, weight); maxTop = Math.max(maxTop, m.top); maxW = Math.max(maxW, m.right - m.left); return m; });
      F = U.clamp(60 / Math.max(0.3, maxTop), 56, 92);
      if (maxW * F + 10 > s - 8) F = Math.max(40, (s - 18) / Math.max(0.2, maxW));
    }
    list.forEach(function (c, i) {
      var x = (i - (n - 1) / 2) * s, k = (x / 92) * (x / 92), g = { i: i, x: x, col: s, digit: isDigit ? c.digit : null };
      if (isDigit) {
        var m = inks[i], mid = (m.left + m.right) / 2, half = digits === 'tube' ? 3.8 : 0.8;
        g.base = 91 + 3 * k;
        g.tx = -mid * F;
        g.F = F;
        g.tipX = x + (m.tip - mid) * F;
        g.top = g.base - m.top * F - half;
      } else {
        g.base = 88 + 6 * k;
        g.tipX = x;
        g.top = g.base - PLAIN_H;
      }
      g.tipY = g.top - WICK;
      out.push(g);
    });
    return out;
  }
  function textEl(g, extra) {
    var a = { x: f(g.tx), y: '0', 'font-size': f(g.F), 'font-family': FAM, 'text-anchor': 'middle', text: g.digit };
    Object.keys(extra).forEach(function (k) { a[k] = extra[k]; });
    return S('text', a);
  }
  function candleArt(g) {
    var kids = [S('ellipse', { cx: '0', cy: '1', rx: g.digit ? '20' : '5.4', ry: g.digit ? '2.6' : '1.7', fill: '#6B3A33', opacity: '.5' })];
    if (!g.digit) {
      kids.push(S('rect', { x: '-3.5', y: f(-PLAIN_H), width: '7', height: f(PLAIN_H), rx: '1.6', fill: 'url(#cake-twist)' }));
      kids.push(S('rect', { x: '-3.5', y: f(-PLAIN_H), width: '7', height: f(PLAIN_H), rx: '1.6', fill: 'url(#cake-round)' }));
      kids.push(S('ellipse', { cx: '0', cy: f(-PLAIN_H), rx: '3.5', ry: '1.2', fill: '#FFEAD0' }));
    } else if (digits === 'tube') {
      kids.push(textEl(g, { fill: 'none', stroke: '#5E2F37', 'stroke-width': '10.5', 'stroke-linejoin': 'round', 'stroke-linecap': 'round', transform: 'translate(.9 1.1)' }));
      kids.push(textEl(g, { fill: 'none', stroke: 'url(#cake-twist)', 'stroke-width': '7.6', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      kids.push(textEl(g, { fill: 'none', stroke: '#FFF', 'stroke-opacity': '.42', 'stroke-width': '1.3', transform: 'translate(-1.5 -1.4)' }));
    } else {
      kids.push(textEl(g, { 'font-weight': '700', fill: 'url(#cake-twist)', stroke: '#5E2F37', 'stroke-width': '1.6', 'paint-order': 'stroke' }));
    }
    var wx = g.tipX - g.x;
    g.wick = S('path', { d: 'M' + f(wx) + ' ' + f(g.top - g.base + 0.6) + 'V' + f(g.tipY - g.base), stroke: WICK_FRESH,
      'stroke-width': '1.6', 'stroke-linecap': 'round', fill: 'none' });
    kids.push(g.wick);
    return S('g', { transform: 'translate(' + f(g.x) + ' ' + f(g.base) + ')' }, kids);
  }
  function flameEl(i, small) {
    var id = 'cake-fg-' + i, w = small ? MFLAME_W : FLAME_W, h = small ? MFLAME_H : FLAME_H;
    var shape = S('svg', { class: 'cake-flame__shape', viewBox: '0 0 20 40', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
      S('defs', null, S('radialGradient', { id: id, cx: '.5', cy: '.74', r: '.68' },
        S('stop', { offset: '0', style: 'stop-color:var(--c-wick)' }),
        S('stop', { offset: '.4', style: 'stop-color:var(--c-wick);stop-opacity:.96' }),
        S('stop', { offset: '.72', style: 'stop-color:var(--c-tungsten);stop-opacity:.92' }),
        S('stop', { offset: '1', style: 'stop-color:var(--c-tungsten);stop-opacity:0' }))),
      S('path', { d: FLAME_D, fill: 'url(#' + id + ')' }),
      S('ellipse', { cx: '10', cy: '29', rx: '3.4', ry: '6.4', style: 'fill:var(--c-wick)', opacity: '.92' }),
      S('ellipse', { cx: '10', cy: '37.2', rx: '4.2', ry: '1.9', style: 'fill:rgba(var(--rgb-moon),.32)' }));
    var seed = typeof i === 'number' ? i : 4;
    var body = U.el('span', { class: 'cake-flame__body', style: { '--cake-fd': (-((seed * 0.37) % 1.1)).toFixed(2) + 's' } },
      U.el('i', { class: 'cake-flame__halo' }), shape);
    var lean = U.el('span', { class: 'cake-flame__lean' }, body);
    var el = U.el('span', { class: 'cake-flame' + (small ? ' cake-flame--match' : ''), 'aria-hidden': 'true', hidden: true }, lean);
    if (!small) el.style.width = pctW(w);
    return { el: el, lean: lean, w: w, h: h };
  }
  /* (re)build the candles: art in the lit SVG (the silhouette copies it through <use>), a flame
     at each wick and a real button over each candle's column (its candle plus 24 px above the wick) */
  function buildCandles() {
    var holderG = R.lit.querySelector('.cake-candles'), list = geometry(), keep = cands;
    while (holderG.firstChild) holderG.removeChild(holderG.firstChild);
    keep.forEach(function (c) { [c.flame && c.flame.el, c.btn].forEach(function (n) { if (n && n.parentNode) n.parentNode.removeChild(n); }); });
    N = list.length;
    cands = list.map(function (g, i) {
      var old = keep[i] || {}, fl = flameEl(i, false), total = N;
      g.lit = !!old.lit; g.pending = !!old.pending && !g.lit; g.dir = 0.82 + ((i * 7) % 5) * 0.08;   // a queued wick stays queued
      holderG.appendChild(candleArt(g));
      if (g.lit || old.burnt) g.wick.setAttribute('stroke', WICK_BURNT);
      g.burnt = !!old.burnt;
      fl.el.style.left = pctX(g.tipX);
      fl.el.style.top = pctY(g.tipY + 2.5);
      fl.el.style.marginLeft = '-' + pctW(fl.w / 2);
      fl.el.style.marginTop = '-' + pctW(fl.h);
      fl.el.style.height = pctY(fl.h);
      g.flame = fl;
      var label = BDAY.t('cake.candleAria', { n: i + 1, total: total });
      g.btn = U.el('button', { type: 'button', class: 'cake-candle', 'data-action': 'light-candle', 'data-index': String(i), hidden: true,
        'aria-label': label === null ? 'ui.cake.candleAria' : label,
        style: { left: pctX(g.x), width: pctW(g.col), minWidth: 'min(44px, calc(' + pctW(2 * g.col) + ' - 2px))', top: 'calc(' + pctY(g.tipY) + ' - 24px)',
          height: 'calc(' + pctY(g.base + 4 - g.tipY) + ' + 24px)' } });
      R.flames.appendChild(fl.el);
      R.buttons.appendChild(g.btn);
      return g;
    });
    restoreCandles();
  }

  /* ---- light: the cake's own candle light (--cake-own, 0–1) and how long a lighting change takes ---- */
  function setOwn(k, ms) {
    R.slot.style.setProperty('--cake-t', Math.max(0, Math.round((ms || 0) * sc())) + 'ms');
    R.slot.style.setProperty('--cake-own', String(Math.round(U.clamp(k, 0, 1) * 1000) / 1000));
  }
  function setState() { BDAY.state.candles = { lit: nLit, total: N, out: gone }; }

  /* ---- flames: grow 0 → 1.3 → 1 on catching, scale to 0 going out; lean and shrink while she blows ---- */
  function stopAnims(el) {
    if (!el || !el.getAnimations) return;
    try { el.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) { /* ignore */ }
  }
  function flameOn(fl, grow) {
    var el = fl.el;
    stopAnims(el);
    el.hidden = false;
    fl.lean.style.transform = '';
    if (!grow) return;
    if (reduced()) U.animate(el, [{ opacity: 0 }, { opacity: 1 }], { ms: 300, reduced: 'run', fill: 'none' });
    else U.animate(el, [{ transform: 'scale(0)' }, { transform: 'scale(1.3)', offset: 0.55 }, { transform: 'scale(1)' }], { ms: 300, easing: U.EASE.out, fill: 'none' });
  }
  function flameOut(fl, ms) {
    var el = fl.el, my = outTok;
    if (el.hidden) return;
    stopAnims(el);
    var kf = reduced() ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(0)', opacity: 0.25 }];
    U.animate(el, kf, { ms: ms, easing: U.EASE['in'], fill: 'forwards', reduced: 'run' }).then(function () {
      if (my !== outTok) return;
      el.hidden = true;
      stopAnims(el);
    });
  }
  function restoreCandles() {
    cands.forEach(function (c) {
      if (c.lit && !gone) flameOn(c.flame, false); else c.flame.el.hidden = true;
      c.btn.hidden = !(struck && !done && !gone && !c.lit && !c.pending);
    });
    applyLean();
  }
  function applyLean() {
    var k = reduced() ? 0 : Math.max(kHold, kMic), on = k > 0.04;
    if (on !== leaning) { leaning = on; R.slot.classList.toggle('is-blowing', on); }
    cands.forEach(function (c) {
      c.flame.lean.style.transform = k > 0.002 ? 'rotate(' + f(14 * k * c.dir) + 'deg) scale(' + (1 - 0.4 * k).toFixed(3) + ')' : '';
    });
  }

  /* ---- fit: the table shot is a centred column (the sign, then the table) above the dock's reserve. Where the
     column is taller than its box (laptop heights: the sign keeps its full cap) the overflow would push
     the table lip down under the dock's words; so the table rides up into the sign's reflection by
     exactly that overflow instead. Nothing changes where the column fits (every S1 size). */
  function fit() {
    var shot = C.shot('table'), sign = shot && shot.querySelector('.shot-table__sign');
    if (!shot || !shot.clientHeight || !R.slot.offsetHeight) return;
    var cs = getComputedStyle(shot), inner = shot.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    var foot = parseFloat(cs.getPropertyValue('--sign-foot')) || 0, hS = R.slot.offsetHeight;
    var over = (sign ? sign.offsetHeight : 0) - foot + hS - inner;
    var m = over > 1 ? Math.min(Math.ceil(over), Math.round(0.5 * hS)) : 0;
    if (m !== fitM) { fitM = m; R.slot.style.marginTop = m ? -m + 'px' : ''; }
  }
  /* ---- layout: the matchbox beside the stand (120 px on desktop, what fits on a phone), the match
     held above it at the cake's top, and the candle pool on the flame row ---- */
  function layout() {
    var slot = R.slot, w = slot.clientWidth, h = slot.clientHeight;
    if (!w || !h) return false;
    fit();
    var u = w / UW, box = slot.getBoundingClientRect(), table = slot.parentNode.getBoundingClientRect(), s = box.width / w || 1;
    var gutter = parseFloat(tok('--gutter', '16')) || 16, right = (table.right - box.left) / s - gutter;
    G.w = w; G.h = h; G.u = u;
    /* the hit area is never under 88 × 64; the box drawn in it keeps the cake's scale (a small
       cake on a landscape phone gets a small box), standing on the table at the area's left */
    G.mbW = Math.max(88, 78 * u); G.mbH = G.mbW * 64 / 88; G.artW = U.clamp(78 * u, 52, G.mbW);
    var standR = w / 2 + STAND_RX * u, kh = G.mbW / 88, k = G.artW / 88;
    var mbL = Math.min(standR + U.clamp(right - standR - G.mbW - 4, 6, Math.min(120, 0.45 * w)), right - G.mbW), mbT = FOOT_Y * u - G.mbH * 56 / 64;
    var artT = 56 * (kh - k);
    R.mb.style.left = px(mbL); R.mb.style.top = px(mbT); R.mb.style.width = px(G.mbW); R.mb.style.height = px(G.mbH);
    R.mbArt.style.top = px(artT); R.mbArt.style.width = px(G.artW); R.mbArt.style.height = px(64 * k);
    G.lying = { x: mbL + 71 * k, y: mbT + artT + 35 * k };     // head right, the stick along the box's top
    G.held = { x: Math.min(right - 8, Math.max(mbL + 0.44 * G.artW, w + 18 * u)), y: Math.min(108 * u, mbT + artT - 22 * k) };   // clear of the cake's side
    G.fp = 7 * u;                                          // the match flame's centre, above the head
    R.match.style.left = px(G.held.x); R.match.style.top = px(G.held.y);
    R.match.style.setProperty('--cake-mk', k.toFixed(3));
    R.match.style.setProperty('--cake-mu', u.toFixed(3) + 'px');
    if (C.isCurrent()) placePool();
    return true;
  }
  function placePool() {
    if (!cands.length || !G.w) return;
    var box = R.slot.getBoundingClientRect(), y = 0, vw = window.innerWidth, vh = window.innerHeight;
    cands.forEach(function (c) { y += c.tipY; });
    y = box.top + (y / cands.length - 9) * (box.height / UH);
    var x = box.left + box.width / 2, dockH = parseFloat(tok('--dock-h', '200')) || 0;
    var limit = dockH > 0 ? vh - dockH - y : vw * 0.6 - x;   // Smoke text stays outside 40 % of the radius (3.4 rule 2)
    BDAY.room.place({ candle: { x: x, y: y, r: Math.min(Math.max(1.9 * box.width, 300), Math.max(160, limit / 0.42)) } });
  }

  /* ---- the match: placed by its head; `translate` moves it, the tilt turns the stick about the head ---- */
  function matchSet(x, y) {
    stopAnims(R.match);
    mT.x = x; mT.y = y;
    R.match.style.translate = px(x) + ' ' + px(y);
  }
  function matchGlide(x, y, ms) {
    stopAnims(R.match);
    var from = px(mT.x) + ' ' + px(mT.y), to = px(x) + ' ' + px(y);
    mT.x = x; mT.y = y;
    R.match.style.translate = to;
    return U.animate(R.match, [{ translate: from }, { translate: to }], { ms: ms, easing: U.EASE.inout, fill: 'none' });
  }
  function tilt(deg, ms) {
    var from = R.tilt.style.rotate || '20deg', to = deg + 'deg';
    stopAnims(R.tilt);
    R.tilt.style.rotate = to;
    if (ms) U.animate(R.tilt, [{ rotate: from }, { rotate: to }], { ms: ms, easing: U.EASE.out, fill: 'none' });
  }
  function slotScale() { var b = R.slot.getBoundingClientRect(); return { b: b, s: b.width / (G.w || b.width || 1) }; }
  function headAt() { var q = slotScale(); return { x: q.b.left + (G.held.x + mT.x) * q.s, y: q.b.top + (G.held.y + mT.y) * q.s }; }
  function flamePoint() { var hd = headAt(); return { x: hd.x, y: hd.y - G.fp * slotScale().s }; }
  function offsetFor(vx, vy) {               // the translate that puts the match flame's centre at viewport (vx, vy)
    var q = slotScale();
    return { x: (vx - q.b.left) / q.s - G.held.x, y: (vy - q.b.top) / q.s + G.fp - G.held.y };
  }
  function wickAt(c) {
    var b = R.slot.getBoundingClientRect();
    return { x: b.left + (c.tipX + UW / 2) / UW * b.width, y: b.top + c.tipY / UH * b.height };
  }
  function matchLying() { R.match.hidden = false; R.match.style.opacity = ''; matchSet(G.lying.x - G.held.x, G.lying.y - G.held.y); tilt(97, 0); }
  function matchLight(grow) {
    R.head.setAttribute('fill', HEAD);
    flameOn(R.mflame, grow);
  }
  function flare() {
    if (reduced()) return;
    var p = headAt();
    BDAY.fx.sparks({ x: p.x, y: p.y - 3, count: 15 });
    R.flare.hidden = false;
    U.animate(R.flare, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.1)', offset: 0.3 }, { opacity: 0, transform: 'scale(1.45)' }],
      { ms: 200, easing: U.EASE.out, fill: 'none' }).then(function () { R.flare.hidden = true; });
  }

  /* ---- words ---- */
  function line(el, key, vars, quiet) {
    if (!BDAY.ui.text(el, key, vars, { say: !quiet })) return false;
    BDAY.ui.show(el);
    return true;
  }
  function counter() {
    if (!BDAY.ui.fill(R.counter, 'cake.counter', { n: nLit, total: N }, { n: 'b' })) return;
    if (R.counter.hidden) BDAY.ui.show(R.counter);
    /* one polite line per result: nothing for 0 (the strike), nothing while more wicks are queued
       (light-all, quick taps), so a run of catches is spoken once, as its last count */
    if (nLit > 0 && !queue.length && !cands.some(function (c) { return c.pending; })) BDAY.ui.say(R.counter.textContent);
  }
  function idle(ctrl, key) {
    var my = ++idleTok;
    C.after(4000, function () { if (my === idleTok && !ctrl.hidden) line(R.hint, key); });
  }
  function used() {
    idleTok++;
    if (!R.hint.hidden) BDAY.ui.hide(R.hint, { fade: 200 });
  }
  function wishLine(quiet) {
    R.wish.className = 'line cake-wish';
    line(R.wish, 'cake.wish', null, quiet);
  }
  function focusEl(el) { try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* ignore */ } } }
  function focusHold() { focusEl(!R.hold.hidden ? R.hold : C.ui); }
  function nextUnlit(from) {
    for (var k = 1; k <= cands.length; k++) {
      var c = cands[(from + k + cands.length) % cands.length];
      if (!c.lit && !c.pending) return c.i;
    }
    return -1;
  }
  /* a lit (or queued) candle's button hides; focus moves to the next unlit candle, else the tape */
  function hideBtn(c) {
    var had = c.btn === document.activeElement;
    c.btn.hidden = true;
    if (!had) return;
    var nx = nextUnlit(c.i);
    focusEl(nx >= 0 ? cands[nx].btn : !R.all.hidden ? R.all : C.ui);
  }

  /* ---- strike: the tape, a tap on the matchbox or a 60 px swipe along its striker ---- */
  function strike() {
    if (struck || gone || C.phase() !== 'unlit') return;
    struck = true;
    used();
    BDAY.sfx.play('strike');
    U.vibrate(15);
    R.mb.classList.add('is-spent');
    flare();
    matchLight(true);
    if (reduced()) { matchSet(0, 0); tilt(20, 0); } else { matchGlide(0, 0, 260); tilt(20, 260); }
    if (!R.line.hidden) BDAY.ui.hide(R.line, { fade: 200 });
    C.phase('match');
    R.carry.hidden = false;
    cands.forEach(function (c) { c.btn.hidden = c.lit || c.pending; });
    counter();
    setState();
    BDAY.ui.show(R.all, { focus: true });
    BDAY.ui.hide(R.strike);
    idle(R.all, 'cake.lightHint');
  }

  /* ---- lighting: taps and light-all queue wicks; the match glides to each (220 ms) and it catches ---- */
  function request(i) {
    var c = cands[i];
    if (!c || c.lit || c.pending || gone || done || !struck) return;
    if (carry.id !== null) { catchCandle(i); return; }
    c.pending = true;
    hideBtn(c);
    queue.push(i);
    run();
  }
  function run() {
    if (cur >= 0 || done) return;
    if (homeId) { C.cancel(homeId); homeId = 0; }
    var i = queue.shift();
    if (i === undefined) { homeId = C.after(380, goHome); return; }
    cur = i;
    var my = ++qtok, go = function () {
      if (my !== qtok || !C.isCurrent()) return;
      cur = -1;
      catchCandle(i);
      run();
    };
    if (reduced()) { C.after(220, go); return; }
    var w = wickAt(cands[i]), o = offsetFor(w.x, w.y);
    matchGlide(o.x, o.y, 220).then(go);
  }
  function goHome() {
    homeId = 0;
    if (done || gone || carry.id !== null || cur >= 0) return;
    matchGlide(0, 0, reduced() ? 0 : 300);
  }
  function flush() {
    qtok++;
    var list = (cur >= 0 ? [cur] : []).concat(queue);
    queue = []; cur = -1;
    if (homeId) { C.cancel(homeId); homeId = 0; }
    list.forEach(catchCandle);
  }
  function catchCandle(i) {
    var c = cands[i];
    if (!c || c.lit || gone) return;
    c.lit = true; c.pending = false; c.burnt = true;
    nLit += 1;
    if (!c.btn.hidden) hideBtn(c);
    c.wick.setAttribute('stroke', WICK_BURNT);
    flameOn(c.flame, true);
    BDAY.sfx.play('catch');
    U.vibrate(10);
    used();
    setOwn(nLit / N, 300);
    BDAY.room.blend('warm', 'candle', nLit / N, { ms: 300 });
    counter();
    setState();
    applyLean();
    if (nLit >= N) allLit();
  }
  function lightAll() {
    if (!struck || done || gone) return;
    used();
    if (carry.id !== null) { cands.forEach(function (c) { if (!c.lit) catchCandle(c.i); }); return; }
    R.all.setAttribute('aria-disabled', 'true');
    cands.forEach(function (c) {
      if (c.lit || c.pending) return;
      c.pending = true;
      c.btn.hidden = true;
      queue.push(c.i);
    });
    run();
  }

  /* ---- all lit: the match is shaken out (a puff), the counter fades; 1.2 s later the wish ---- */
  function allLit() {
    if (done) return;
    done = true;
    C.phase('lit');
    qtok++; queue = []; cur = -1;
    if (homeId) { C.cancel(homeId); homeId = 0; }
    endCarry();
    R.carry.hidden = true;
    used();
    R.all.removeAttribute('aria-disabled');
    BDAY.ui.hide(R.all);
    BDAY.ui.hide(R.counter, { fade: 300 });
    var p = flamePoint();
    flameOut(R.mflame, 150);
    R.head.setAttribute('fill', HEAD_BURNT);
    if (!reduced()) {
      BDAY.fx.puff({ x: p.x, y: p.y });
      U.animate(R.tilt, [{ rotate: '20deg' }, { rotate: '2deg' }, { rotate: '36deg' }, { rotate: '9deg' }, { rotate: '20deg' }], { ms: 400, easing: 'linear', fill: 'none' });
    }
    C.after(420, function () {
      U.animate(R.match, [{ opacity: 1 }, { opacity: 0 }], { ms: 300, reduced: 'run', fill: 'forwards' })
        .then(function () { if (done) { R.match.hidden = true; stopAnims(R.match); } });
    });
    C.after(1200, function () { wish(false); });
  }

  /* ---- the wish: push in, chrome at 50 %, the song hushes; 2.5 s later the hold tape (and the mic) ---- */
  function wish(fromEntry) {
    C.phase('wish');
    back = 'wish';
    if (!reduced()) BDAY.director.shotState('table', 'pushed', { ms: 2400 });
    BDAY.ui.chrome.mode('dim');
    if (fromEntry) BDAY.audio.hush(0); else BDAY.audio.hush(3000, { cut: 'start' });
    wishLine(false);
    offerMic = BDAY.mic.available();
    R.holdSlot.hidden = false;
    R.micSlot.hidden = !offerMic;
    C.after(2500, function () {
      if (gone) return;
      BDAY.ui.show(R.hold, { focus: true });
      if (offerMic && BDAY.mic.available()) {
        BDAY.ui.show(R.mic);
        if (BDAY.ui.text(R.micNote, 'cake.micNote')) BDAY.ui.show(R.micNote);
      }
    });
  }
  function longer() {
    if (longerId) C.cancel(longerId);
    R.wish.className = 'direction cake-wish';
    if (!line(R.wish, 'cake.holdLonger')) wishLine(true);
    longerId = C.after(2500, function () { longerId = 0; if (!gone) wishLine(true); });
  }

  /* ---- blow-out: flames out left to right, an ember and a smoke thread per wick, the room follows
     them down; at the last flame the wish time is stored and the peak cuts in (same shot) ---- */
  function blowOut() {
    if (gone || !C.isCurrent()) return;
    gone = true;
    BDAY.mic.stop();
    if (longerId) { C.cancel(longerId); longerId = 0; }
    if (C.phase() !== 'blowing') C.phase('blowing');
    kMic = 0;
    var list = cands.slice().sort(function (a, b) { return a.tipX - b.tipX; }), n = list.length;
    if (reduced()) {
      list.forEach(function (c) { flameOut(c.flame, 200); });
      setOwn(0, 200);
      BDAY.room.blend('black', 'candle', 0, { ms: 200 });
      C.after(200, finishOut);
      return;
    }
    var step = n > 1 ? Math.min(60, 120 / (n - 1)) : 0;   // 60 ms apart; closer for 4+ so the peak starts within 1.5 s of a click
    /* the peak cuts in as the last flame is all but gone (100 of its 120 ms; it finishes under the cut),
       which leaves the 1.5 s budget about 100 ms of slack for a slow phone's late frames */
    list.forEach(function (c, j) {
      C.after(j * step, function () {
        var w = wickAt(c), left = n - j - 1;
        flameOut(c.flame, 120);
        BDAY.fx.embers({ points: [w], lifeMs: 1200 });
        BDAY.fx.smoke({ x: w.x, y: w.y, lifeMs: 3500, seed: c.i + 1 });
        setOwn(left / n, 120);
        BDAY.room.blend('black', 'candle', left / n, { ms: 120 });
      });
    });
    C.after((n - 1) * step + 100, finishOut);
  }
  function finishOut() {
    nLit = 0;
    setState();
    BDAY.director.setWish(U.now());
    C.phase('out');
    C.goTo('peak', { via: 'cut' });
  }

  /* ---- the mic (only where it can work): listening leans the flames; a 350 ms breath blows them out ---- */
  function useMic() {
    if (gone || R.mic.hidden || !BDAY.mic.available()) return;
    R.mic.setAttribute('aria-disabled', 'true');
    var fail = function () {
      if (gone || !C.isCurrent()) return;
      var had = R.mic === document.activeElement;
      R.mic.hidden = true;
      R.mic.removeAttribute('aria-disabled');
      R.micNote.hidden = true;
      R.micLine.hidden = true;
      kMic = 0;
      applyLean();
      line(R.micLine, 'cake.micFailed');
      if (C.phase() === 'listening') C.phase('wish');
      if (back === 'listening') back = 'wish';
      if (had) focusHold();
    };
    BDAY.mic.start({
      onState: function (s) {
        if (s !== 'listening' || gone || !C.isCurrent()) return;
        var had = R.mic === document.activeElement;
        R.mic.hidden = true;
        R.mic.removeAttribute('aria-disabled');
        line(R.micLine, 'cake.listening');
        if (C.phase() === 'blowing') back = 'listening'; else C.phase('listening');
        if (had) focusHold();
      },
      onLevel: function (k) {
        if (gone || !C.isCurrent()) return;
        kMic += (Math.min(1, k) - kMic) * 0.35;
        applyLean();
      },
      onBlow: function () { blowOut(); },
      onFail: fail
    });
  }

  /* ---- carry the flame: press anywhere on the shot (outside the controls), the match jumps to the
     finger with its flame 28 px above it; wicks within 18 px catch; release → it glides back ---- */
  function onCake(x, y) {
    var b = R.slot.getBoundingClientRect(), top = b.top, k = b.height / UH;
    cands.forEach(function (c) { top = Math.min(top, b.top + c.tipY * k); });
    return x >= b.left && x <= b.right && y >= top - 24 && y <= b.top + 205 * k;
  }
  function carryTo(x, y) {
    var o = offsetFor(x, y - LIFT);
    matchSet(o.x, o.y);
    for (var i = 0; i < cands.length && carry.id !== null; i++) {
      var c = cands[i];
      if (c.lit || c.pending) continue;
      var w = wickAt(c), dx = w.x - x, dy = w.y - (y - LIFT);
      if (dx * dx + dy * dy <= CATCH * CATCH) BDAY.ui.trigger('light-candle', { index: i });
    }
  }
  function carryDown(e) {
    if (carry.id !== null || done || gone || !C.isCurrent() || C.phase() !== 'match') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    carry.id = e.pointerId; carry.sx = e.clientX; carry.sy = e.clientY; carry.moved = false;
    carry.onCake = onCake(e.clientX, e.clientY);
    try { R.carry.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ }
    flush();
    if (done) return;
    used();
    carryTo(e.clientX, e.clientY);
  }
  function carryMove(e) {
    if (e.pointerId !== carry.id) return;
    if (!carry.moved && Math.abs(e.clientX - carry.sx) + Math.abs(e.clientY - carry.sy) > 10) carry.moved = true;
    carryTo(e.clientX, e.clientY);
  }
  function carryUp(e) {
    if (e.pointerId !== carry.id) return;
    var tap = !carry.moved && e.type === 'pointerup' && carry.onCake;
    endCarry();
    if (done || gone || !C.isCurrent()) return;
    if (tap) {
      var nx = nextUnlit(-1);
      if (nx >= 0) BDAY.ui.trigger('light-candle', { index: nx });   // a tap on the cake: the next candle, left to right
    }
    if (cur < 0 && !queue.length && !done) matchGlide(0, 0, reduced() ? 0 : 300);
  }
  function endCarry() {
    if (carry.id === null) return;
    try { R.carry.releasePointerCapture(carry.id); } catch (x) { /* ignore */ }
    carry.id = null;
  }

  /* ---- mount: the art, the matchbox and match, the candle buttons, the dock ---- */
  function mount(root, ctx) {
    C = ctx; U = BDAY.util; S = U.svg;
    var slot = R.slot = ctx.shot('table').querySelector('.shot-table__cake');
    R.carry = U.el('div', { class: 'cake-carry', 'aria-hidden': 'true', hidden: true });
    R.dark = S('svg', { class: 'cake-art cake-art--dark', viewBox: VB, 'aria-hidden': 'true', focusable: 'false' });
    R.dark.innerHTML = NIGHT + '<use href="#cake-scene" xlink:href="#cake-scene" filter="url(#cake-night)"/>';
    R.lit = S('svg', { class: 'cake-art cake-art--lit', viewBox: VB, 'aria-hidden': 'true', focusable: 'false' });
    R.lit.innerHTML = artMarkup();
    R.glow = U.el('i', { class: 'cake-glow', 'aria-hidden': 'true' });
    R.flames = U.el('div', { class: 'cake-flames', 'aria-hidden': 'true' });
    R.buttons = U.el('div', { class: 'cake-hits' });
    R.mb = U.el('div', { class: 'cake-matchbox', 'aria-hidden': 'true' });
    R.mb.innerHTML = MATCHBOX;
    R.mbArt = R.mb.firstChild;
    R.head = S('ellipse', { cx: '0', cy: '1.2', rx: '2.9', ry: '3.9', fill: HEAD });
    R.tilt = U.el('span', { class: 'cake-match__tilt' }, S('svg', { class: 'cake-match__stick', viewBox: '-6 -6 12 62', 'aria-hidden': 'true', focusable: 'false' },
      S('rect', { x: '-1.5', y: '2', width: '3', height: '50', rx: '1', fill: '#E2C29A' }),
      S('rect', { x: '-1.5', y: '2', width: '1.1', height: '50', fill: '#FFF', opacity: '.3' }), R.head));
    R.mflame = flameEl('m', true);
    R.flare = U.el('i', { class: 'cake-flare', hidden: true });
    R.match = U.el('span', { class: 'cake-match', 'aria-hidden': 'true' }, R.tilt, R.flare, R.mflame.el);
    [R.carry, R.dark, R.lit, R.glow, R.flames, R.buttons, R.mb, R.match].forEach(function (n) { slot.appendChild(n); });

    R.line = U.el('p', { class: 'direction', hidden: true });
    R.counter = U.el('p', { class: 'counter', hidden: true });
    R.hint = U.el('p', { class: 'direction cake-hint', hidden: true });
    R.wish = U.el('p', { class: 'line cake-wish', hidden: true });
    R.strike = BDAY.ui.tape('cake.strike', 'strike-match');
    R.all = BDAY.ui.tape('cake.light', 'light-all');
    R.hold = BDAY.ui.tape('cake.hold', 'blow', { variant: 'hold' });
    R.holdSlot = U.el('div', { class: 'cake-holdslot', hidden: true }, R.hold);
    R.mic = BDAY.ui.ghost('cake.useMic', 'use-mic');
    R.micLine = U.el('p', { class: 'direction', hidden: true });
    R.micNote = U.el('p', { class: 'note', hidden: true });
    R.micSlot = U.el('div', { class: 'cake-micslot', hidden: true }, R.mic, R.micLine, R.micNote);
    [R.line, R.counter, R.hint, R.wish, R.strike, R.all, R.holdSlot, R.micSlot].forEach(function (n) { ctx.dock.appendChild(n); });

    holder = BDAY.ui.hold(R.hold, {
      onProgress: function (k) {
        kHold = k;
        if (!C.isCurrent()) return;
        var p = C.phase();
        if (!gone && k > lastK + 1e-4 && (p === 'wish' || p === 'listening')) { back = p; C.phase('blowing'); }
        lastK = k;
        applyLean();
      },
      onRelease: function () {
        if (gone || !C.isCurrent()) return;
        if (C.phase() === 'blowing') C.phase(back);
        longer();
      },
      onComplete: function () { blowOut(); }
    });
    ctx.action('strike-match', strike);
    ctx.action('light-candle', function (el) { request(+el.getAttribute('data-index')); });
    ctx.action('light-all', lightAll);
    ctx.action('blow', function () { if (!gone) holder.complete(); });
    ctx.action('use-mic', useMic);

    /* the matchbox: a tap strikes; dragging slides the match along the box, 60 px across strikes */
    BDAY.ui.drag(R.mb, {
      onMove: function (dx) {
        if (struck || !C.isCurrent()) return;
        used();
        matchSet(G.lying.x - G.held.x + U.clamp(dx, -0.62 * G.artW, 0.25 * G.artW), G.lying.y - G.held.y);
      },
      onEnd: function (dx, dy) {
        if (struck || !C.isCurrent()) return;
        if (Math.abs(dx) >= 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
          BDAY.ui.trigger('strike-match');
          if (!struck) BDAY.ui.trigger('strike-match');   // ui.drag swallows the first click after a drag, which can be this one
        } else matchGlide(G.lying.x - G.held.x, G.lying.y - G.held.y, 200);
      }
    });
    ctx.listen(R.mb, 'pointerdown', function () { if (!struck) used(); });
    ctx.listen(R.mb, 'click', function () { if (!struck && C.isCurrent()) BDAY.ui.trigger('strike-match'); });
    ctx.listen(R.carry, 'pointerdown', carryDown);
    ctx.listen(R.carry, 'pointermove', carryMove);
    ctx.listen(R.carry, 'pointerup', carryUp);
    ctx.listen(R.carry, 'pointercancel', carryUp);
    ctx.listen(R.strike, 'pointerdown', used);
    ctx.listen(R.all, 'pointerdown', used);
    ctx.listen(BDAY, 'reduced', applyLean);
    if (window.ResizeObserver) {   // the slot, and the sign and shot that the table's fit depends on
      var ro = new ResizeObserver(function () { safe(function () { if (layout()) settleMatch(); }); });
      [slot, ctx.shot('table'), ctx.shot('table').querySelector('.shot-table__sign')].forEach(function (n) { if (n) ro.observe(n); });
    }

    var list = BDAY.cfg.candles || [];
    buildCandles();
    if (list.length && list[0].kind === 'digit') {
      BDAY.fonts.ready.then(function () { return BDAY.fonts.load('400 100px "Bungee Hairline"', '0123456789'); })
        .then(function (ok) { safe(function () { setDigits(ok ? 'tube' : 'fill'); }); });
      ctx.listen(BDAY, 'fonts:late', function (d) { if (d && d.family === 'Bungee Hairline') setDigits('tube'); });
    }
    reset();
  }
  function setDigits(mode) {
    if (digits === mode) return;
    digits = mode;
    var had = -1;
    cands.forEach(function (c) { if (c.btn === document.activeElement) had = c.i; });
    buildCandles();
    if (had >= 0 && cands[had] && !cands[had].btn.hidden) focusEl(cands[had].btn);
    if (C.isCurrent()) placePool();
  }
  /* the match's resting pose for the current state (after a layout change) */
  function settleMatch() {
    if (carry.id !== null || cur >= 0) return;
    if (!struck) matchLying(); else if (!done) matchSet(0, 0);
  }

  /* ---- the visit ---- */
  function enter(ctx) {
    qtok++; idleTok++; queue = []; cur = -1; homeId = 0; longerId = 0;
    endCarry();
    kHold = kMic = lastK = 0;
    if (holder) holder.reset();
    layout();
    if (ctx.entry.phase === 'wish') {           // relight, and ?scene=peak: every candle lit at once
      outTok++;
      gone = false; struck = true; done = true;
      cands.forEach(function (c) { c.lit = true; c.pending = false; c.burnt = true; c.wick.setAttribute('stroke', WICK_BURNT); });
      nLit = N;
      restoreCandles();
      [R.line, R.counter, R.hint, R.strike, R.all, R.hold, R.mic, R.micLine, R.micNote].forEach(function (n) { stopAnims(n); n.hidden = true; });
      R.carry.hidden = true;
      R.match.hidden = true;
      R.mb.classList.add('is-spent');
      setOwn(1, 0);
      setState();
      BDAY.room.cue('candle', { ms: 0 });
      placePool();
      wish(true);
      return;
    }
    settleMatch();
    BDAY.room.cue('warm');
    setOwn(nLit / Math.max(1, N), cueMs());
    setState();
    ctx.at(600, function () {
      line(R.line, 'cake.enter');
      BDAY.ui.show(R.strike, { focus: true });
      idle(R.strike, 'cake.strikeHint');
    });
  }
  function exit() {
    BDAY.mic.stop();
    endCarry();
    R.carry.hidden = true;
    idleTok++; qtok++; queue = []; cur = -1; homeId = 0; longerId = 0;
    /* the cake is now lit by the room alone: its next change is the sign's spill rising over 2B */
    R.slot.style.setProperty('--cake-t', Math.round((reduced() ? 200 : 2 * beatMs()) * sc()) + 'ms');
  }
  function reset() {
    outTok++; qtok++; idleTok++; queue = []; cur = -1; homeId = 0; longerId = 0;
    endCarry();
    if (BDAY.mic.state !== 'idle') BDAY.mic.stop();
    gone = false; struck = false; done = false; offerMic = false;
    kHold = kMic = lastK = 0; back = 'wish';
    if (holder) holder.reset();
    cands.forEach(function (c) {
      c.lit = false; c.pending = false; c.burnt = false;
      c.wick.setAttribute('stroke', WICK_FRESH);
      stopAnims(c.flame.el);
      c.flame.el.hidden = true;
      c.btn.hidden = true;
    });
    nLit = 0;
    applyLean();
    [R.match, R.tilt, R.mflame.el, R.flare].forEach(stopAnims);
    R.mflame.el.hidden = true;
    R.flare.hidden = true;
    R.head.setAttribute('fill', HEAD);
    R.mb.classList.remove('is-spent');
    matchLying();
    [R.line, R.counter, R.hint, R.wish, R.strike, R.all, R.holdSlot, R.hold, R.micSlot, R.mic, R.micLine, R.micNote].forEach(function (n) {
      stopAnims(n);
      n.hidden = true;
    });
    R.wish.className = 'line cake-wish';
    R.all.removeAttribute('aria-disabled');
    R.mic.removeAttribute('aria-disabled');
    R.carry.hidden = true;
    setOwn(0, 0);
    setState();
  }
  /* deep links past the cake: candles lit then out (no smoke), the wish time stored */
  function prepare() {
    reset();
    struck = true; done = true; gone = true;
    cands.forEach(function (c) { c.burnt = true; c.wick.setAttribute('stroke', WICK_BURNT); });
    R.match.hidden = true;
    R.mb.classList.add('is-spent');
    setState();
    BDAY.director.setWish(U.now());
  }
  /* rotation or resize: a running light-all jumps to its end, the props are placed again */
  function resize() {
    endCarry();
    if (cur >= 0 || queue.length) flush();
    if (layout()) settleMatch();
  }

  BDAY.scene('cake', {
    phases: ['unlit', 'match', 'lit', 'wish', 'listening', 'blowing', 'out'],
    entry: { action: 'bring-cake', label: 'projector.bringCake', via: 'dip' },
    shot: 'table',
    mount: mount, enter: enter, exit: exit, reset: reset, prepare: prepare, resize: resize
  });
})(window.BDAY = window.BDAY || {});
