/* js/scenes/marquee.js · BDAY.Marquee, the signature sign renderer (SPEC 4).
   Font-driven marquee: works for any lettering the browser can render.
   1. The lettering is set in "Bungee Hairline" (a monoline sign skeleton),
      condensed to 64% width (SX), one grapheme at a time.
   2. Each glyph is rasterised once into a small sampling canvas (2 px per CSS px),
      walked breadth-first from its first ink pixel (raster order), and sampled
      greedily twice: dense points (0.034H) become the painted face (a round-capped
      polyline); sparse points (0.102H) become the bulbs, already in writing order.
   3. Everything is painted into ONE <canvas> sized to the sign. Bloom, the lit and
      chase frames and the table reflection are cached offscreen, so a steady state
      costs one drawImage.
   No per-bulb DOM, no CSS filters, no per-bulb animations. The reference is
   build/marquee.js; the production deltas (SPEC 4.4) are: weight 400 + fontString(),
   graphemes, the lit-frame cache, staticFrame / unwriteFrame / blank, viewport boxes,
   destroy(), plus the look options band / bloomScale and set(). It touches nothing
   but its own canvas. */
(function (root) {
  'use strict';
  var BDAY = root.BDAY || (root.BDAY = {});

  var R = {                    // geometry, as fractions of the cap height H
    face: 0.157, groove: 0.072, shadow: 0.168, depthX: 0.022, depthY: 0.034,
    bulb: 0.027, socket: 0.037, halo: 0.115, bloom: 0.28,
    spacing: 0.102, dense: 0.034, gap: 0.10, space: 0.34, pad: 0.12,
    head: 0.42, lineGap: 0.2, reflect: 0.42
  };
  var FONT = { family: '"Bungee Hairline", "Helvetica Neue", Roboto, "Segoe UI", sans-serif', weight: '400', sx: 0.64 };
  var SAMPLE = 2;
  var FACE = ['#ff93ac', '#E8577B', '#b8395c'];   // lit face gradient (top, mid, bottom)

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function fontAt(px) { return FONT.weight + ' ' + px + 'px ' + FONT.family; }
  /* one entry per user-perceived character: É, ♥ and ❤️ are each one letter */
  function graphemes(s) {
    s = String(s == null ? '' : s);
    try {
      if (root.Intl && Intl.Segmenter) {
        var out = [], it = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s);
        Array.from(it).forEach(function (g) { out.push(g.segment); });
        return out;
      }
    } catch (e) { /* fall back */ }
    return Array.from(s);
  }
  /* the pieces one line is lit in, left to right on screen. A right-to-left word (Hebrew, Arabic and the
     like) is one piece, filled as one shaped run so its letters join and read right to left, and a line
     holding one lays its words out right to left; everything else is one piece per grapheme. */
  var RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/, LTR = /[A-Za-z\u00C0-\u024F\u0370-\u04FF\u0900-\u1FFF\u3040-\u9FFF\uAC00-\uD7AF]/;
  function segments(line) {
    line = String(line == null ? '' : line);
    var r = line.search(RTL), l = line.search(LTR), rtl = r >= 0 && (l < 0 || r < l);   // the first strong letter decides
    var words = line.split(' '), out = [];
    if (rtl) words.reverse();
    words.forEach(function (w, i) {
      if (i) out.push(' ');
      if (w) Array.prototype.push.apply(out, RTL.test(w) ? [w] : graphemes(w));
    });
    return { segs: out, rtl: rtl };
  }

  /* a symbol from the fallback face (♥ and the like) is scaled into the cap box, so it neither towers
     over the letters nor wins the one-line/two-line choice on its own width; letters and digits
     (accents, other scripts) keep their own size. probe.font is set by the caller. */
  var LETTER = /[0-9A-Za-z\u00C0-\u024F\u0370-\u1FFF\u2C00-\u2DFF\u3040-\uD7FF\uF900-\uFDFF\uFE30-\uFFEF]/;
  function symScale(probe, ch) {
    if (LETTER.test(ch)) return 1;
    var m = probe.measureText(ch), c = probe.measureText('H').actualBoundingBoxAscent || 0;
    var h = (m.actualBoundingBoxAscent || 0) + Math.max(0, m.actualBoundingBoxDescent || 0);
    return c > 0 && h > c * 1.04 ? c / h : 1;
  }

  /* ---- 1. sample one glyph ------------------------------------------------ */
  function sampleGlyph(ch, fontPx) {
    var probe = canvas(4, 4).getContext('2d'); probe.font = fontAt(fontPx);
    var k = symScale(probe, ch);
    if (k < 1) probe.font = fontAt(fontPx * k);
    var m = probe.measureText(ch);
    var L = (m.actualBoundingBoxLeft || 0) * FONT.sx, Rt = (m.actualBoundingBoxRight || m.width) * FONT.sx;
    var A = m.actualBoundingBoxAscent || fontPx * 0.7, D = Math.max(0, m.actualBoundingBoxDescent || 0);
    var mar = 4, cv = canvas((L + Rt) * SAMPLE + mar * 2, (A + D) * SAMPLE + mar * 2), cx = cv.getContext('2d');
    cx.scale(SAMPLE, SAMPLE); cx.translate(mar / SAMPLE + L, mar / SAMPLE + A); cx.scale(FONT.sx, 1);
    cx.font = probe.font; cx.fillStyle = '#fff'; cx.fillText(ch, 0, 0);
    var W = cv.width, Hh = cv.height, px = cx.getImageData(0, 0, W, Hh).data, N = W * Hh;
    var ink = new Uint8Array(N), dist = new Float32Array(N).fill(-1), comps = [];
    for (var i = 0; i < N; i++) ink[i] = px[i * 4 + 3] > 90 ? 1 : 0;
    for (var s = 0; s < N; s++) {                       // BFS per connected component
      if (!ink[s] || dist[s] >= 0) continue;
      var q = [s], qi = 0; dist[s] = 0;
      while (qi < q.length) {
        var c = q[qi++], x0 = c % W, y0 = (c / W) | 0;
        for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
          var nx = x0 + dx, ny = y0 + dy, nb = ny * W + nx;
          if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= W || ny >= Hh || !ink[nb] || dist[nb] >= 0) continue;
          dist[nb] = dist[c] + (dx && dy ? 1.414 : 1); q.push(nb);
        }
      }
      comps.push(q);
    }
    if (RTL.test(ch)) {                                 // a shaped right-to-left word: its pieces from the right
      var right = function (q) { var r = 0; q.forEach(function (c) { r = Math.max(r, c % W); }); return r; };
      comps.forEach(function (q) { q.r = right(q); });
      comps.sort(function (a, b) { return b.r - a.r; });
    } else comps.sort(function (a, b) { return b.length - a.length; });   // body first, accents after
    var order = [], off = 0;
    comps.forEach(function (q) { var mx = 0; q.forEach(function (c) { dist[c] += off; mx = Math.max(mx, dist[c]); order.push(c); }); off = mx + 8; });
    function greedy(spacing, link) {                   // accept points >= spacing apart, in BFS order
      var grid = {}, pts = [];
      for (var k = 0; k < order.length; k++) {
        var c = order[k], x = c % W, y = (c / W) | 0, gx = Math.floor(x / spacing), gy = Math.floor(y / spacing), ok = true, par = null, best = 1e9;
        for (var yy = gy - 2; yy <= gy + 2 && ok; yy++) for (var xx = gx - 2; xx <= gx + 2 && ok; xx++) {
          var cell = grid[xx + ',' + yy]; if (!cell) continue;
          for (var j = 0; j < cell.length; j++) {
            var o = cell[j], dd = Math.hypot(o.x - x, o.y - y);
            if (dd < spacing) { ok = false; break; }
            if (link && dd < spacing * 1.9 && dd < best && dist[c] - o.d <= dd * 1.7 + 1) { best = dd; par = o; }
          }
        }
        if (!ok) continue;
        var pt = { x: x, y: y, d: dist[c], par: par };
        (grid[gx + ',' + gy] || (grid[gx + ',' + gy] = [])).push(pt); pts.push(pt);
      }
      return pts;
    }
    return { L: L, R: Rt, A: A, D: D, mar: mar, greedy: greedy };
  }

  /* ---- 2. layout: one line, or two when that makes letters >= 25% taller ---- */
  function layout(text, o) {
    var probe = canvas(4, 4).getContext('2d'), F = 100; probe.font = fontAt(F);
    var cap = (probe.measureText('H').actualBoundingBoxAscent || 63) / F;
    function units(str) {
      var u = R.pad * 2, first = true, gs = segments(str).segs;
      for (var i = 0; i < gs.length; i++) {
        if (gs[i] === ' ') { u += R.space; first = true; continue; }
        var m = probe.measureText(gs[i]), k = symScale(probe, gs[i]);
        u += ((m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || m.width)) * k * FONT.sx / (F * cap) + R.face + (first ? 0 : R.gap);
        first = false;
      }
      return u;
    }
    var words = String(text || '').split(/\s+/).filter(Boolean), lines = [words.join(' ')];
    var H = Math.min(o.maxCap, o.maxWidth / units(lines[0]));
    if (words.length > 1) {
      var best = null;
      for (var s = 1; s < words.length; s++) {
        var a = words.slice(0, s).join(' '), b = words.slice(s).join(' '), u = Math.max(units(a), units(b));
        if (!best || u < best.u) best = { u: u, l: [a, b] };
      }
      var H2 = Math.min(o.maxCap2 || o.maxCap * 0.8, o.maxWidth / best.u);
      if (H2 > H * 1.25) { lines = best.l; H = H2; }
    }
    return { lines: lines, H: Math.max(o.minCap || 22, H), fontPx: Math.max(o.minCap || 22, H) / cap, units: units };
  }

  function sprite(r, stops) {
    var c = canvas(r * 2, r * 2), x = c.getContext('2d'), g = x.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); }); x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2); return c;
  }
  function hash(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; }

  /* ---- 3. the sign ---------------------------------------------------------- */
  /* opts: maxWidth, maxCap, maxCap2, minCap (CSS px); budget (max bulbs: spacing widens,
     letters are never dropped); dprCap; cache (keep the lit frames offscreen);
     reflection (draw the cached reflection); band (reserve the reflection band even when it
     is not drawn, so the layout is the same on every tier; default = reflection);
     bloomScale (1, .5 or 0: the watchdog's levels) */
  function Marquee(cv, text, opts) { this.cv = cv; this.o = opts || {}; this.text = text; this.cache = {}; this.lit = {}; this.build(); }

  Marquee.prototype.build = function () {
    var o = this.o, lay = layout(this.text, o), H = lay.H, self = this;
    this.cache = {}; this.lit = {};
    this.H = H; this.lines = lay.lines;
    this.dpr = Math.min(o.dprCap || 2, root.devicePixelRatio || 1);
    var reflH = o.reflection || o.band ? H * R.reflect : 0, top = H * R.head, letters = [], up = [], dn = [];
    lay.lines.forEach(function (line, li) {
      var x = (o.maxWidth - lay.units(line) * H) / 2 + R.pad * H, first = true, sg = segments(line), gs = sg.segs, from = letters.length;
      up[li] = H; dn[li] = 0;
      for (var i = 0; i < gs.length; i++) {
        var ch = gs[i];
        if (ch === ' ') { x += R.space * H; first = true; continue; }
        if (!first) x += R.gap * H; first = false;
        var g = sampleGlyph(ch, lay.fontPx), w = g.L + g.R;
        up[li] = Math.max(up[li], g.A); dn[li] = Math.max(dn[li], g.D);
        letters.push({ ch: ch, g: g, line: li, x: x, w: w });
        x += w + R.face * H;
      }
      if (sg.rtl) Array.prototype.push.apply(letters, letters.splice(from).reverse());   // written right to left
    });
    /* line pitch: the reference's 1.2 H, widened only when an accent on the lower line (or a
       descender on the upper one) would otherwise run into the line above (MARÍA under JOSÉ) */
    var pitch = H * (1 + R.lineGap);
    for (var k = 1; k < lay.lines.length; k++) {
      var need = dn[k - 1] + up[k] + H * R.lineGap;
      if (need > pitch + 0.08 * H) pitch = need;
    }
    this.pitch = pitch;
    this.baseY = top + H + (lay.lines.length - 1) * pitch;
    this.wCss = o.maxWidth; this.hCss = this.baseY + H * 0.12 + reflH;
    this.cv.width = Math.round(this.wCss * this.dpr); this.cv.height = Math.round(this.hCss * this.dpr);
    this.cv.style.width = this.wCss + 'px'; this.cv.style.height = this.hCss + 'px';
    letters.forEach(function (L) {
      var g = L.g, base = top + H + L.line * pitch;
      L.ox = L.x + R.face * H / 2; L.base = base;
      L.box = { x: L.x, y: base - g.A - R.face * H / 2, w: L.w + R.face * H, h: g.A + g.D + R.face * H };
    });
    function toCss(L, p) { return { x: L.ox + (p.x - L.g.mar) / SAMPLE, y: L.base - L.g.A + (p.y - L.g.mar) / SAMPLE, d: p.d / SAMPLE }; }
    var spacing = Math.max(4.2, H * R.spacing), budget = o.budget || 320, total = 0;
    function sampleAll(k) {
      total = 0;
      letters.forEach(function (L) {
        L.bulbs = L.g.greedy(spacing * k * SAMPLE, false).map(function (p) { return toCss(L, p); });
        total += L.bulbs.length;
      });
    }
    letters.forEach(function (L) {
      L.dense = L.g.greedy(Math.max(2, H * R.dense * SAMPLE), true).map(function (p) { var c = toCss(L, p); c.par = p.par ? toCss(L, p.par) : null; return c; });
      /* the box hugs the painted face vertically: Bungee Hairline's caps stand ~14 % of the size above
         the alphabetic baseline, so base + descent left an empty band under every letter */
      if (!L.dense.length) return;
      var y0 = Infinity, y1 = -Infinity;
      L.dense.forEach(function (q) { y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
      L.box.y = y0 - R.face * H / 2;
      L.box.h = y1 - y0 + R.face * H / 2 + (R.shadow / 2 + R.depthY) * H;
    });
    var widen = 1;
    sampleAll(widen);
    /* budget: widen the spacing, never drop letters; the greedy pass is not exactly proportional,
       so up to two more passes keep the count at or under the budget */
    for (var pass = 0; pass < 3 && total > budget; pass++) { widen *= total / budget; sampleAll(widen); }
    var bulbs = [];
    letters.forEach(function (L, li) {
      L.maxD = Math.max(1, L.bulbs.reduce(function (m, p) { return Math.max(m, p.d); }, 0));
      L.denseMax = Math.max(1, L.dense.reduce(function (m, p) { return Math.max(m, p.d); }, 0));
      L.i = li;
      L.bulbs.forEach(function (b) { b.li = li; b.k = bulbs.length; bulbs.push(b); });
      L.path = self.facePath(L, Infinity);
    });
    this.letters = letters; this.bulbs = bulbs;
    var d = this.dpr;
    this.spr = {
      glass: sprite(Math.max(2, H * R.bulb * d), [[0, '#fffef8'], [0.4, '#ffe6b4'], [0.72, '#ffb25b'], [0.88, 'rgba(227,134,46,.95)'], [1, 'rgba(227,134,46,0)']]),
      halo: sprite(Math.max(4, H * R.halo * d), [[0, 'rgba(255,214,160,.7)'], [0.3, 'rgba(255,178,91,.26)'], [0.7, 'rgba(255,160,70,.06)'], [1, 'rgba(255,154,64,0)']]),
      bloom: sprite(Math.max(8, H * R.bloom * d), [[0, 'rgba(255,170,90,.16)'], [0.5, 'rgba(255,150,70,.06)'], [1, 'rgba(255,140,60,0)']])
    };
    if (this.bloomScale() > 0) { this.bloomLayer(); this.letterBloom(); }   // pre-warm: never stamp the bloom on the clunk frame
  };

  Marquee.prototype.bloomScale = function () { var b = this.o.bloomScale; return b == null ? 1 : Math.max(0, +b || 0); };

  Marquee.prototype.facePath = function (L, upTo) {
    var p = new Path2D();
    L.dense.forEach(function (q) {
      if (q.d > upTo) return;
      if (q.par) { p.moveTo(q.par.x, q.par.y); p.lineTo(q.x, q.y); } else { p.moveTo(q.x, q.y); p.lineTo(q.x + 0.01, q.y); }
    });
    return p;
  };

  /* state: { lit(L) -> 0..1 written portion of the face; level(b) -> 0..1.2 bulb level;
              glint: alpha of unlit glass glints; faces: draw unlit faces?; bloom: 0..1; reflect: bool } */
  Marquee.prototype.paint = function (st) {
    var cv = this.cv, cx = cv.getContext('2d'), d = this.dpr, H = this.H, s = this.spr, self = this, bs = this.bloomScale();
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    cx.clearRect(0, 0, cv.width, cv.height); cx.setTransform(d, 0, 0, d, 0, 0);
    cx.lineCap = 'round'; cx.lineJoin = 'round';
    this.letters.forEach(function (L) {
      var lit = st.lit ? st.lit(L) : 0;
      if (st.faces || lit > 0) {
        cx.save(); cx.translate(H * R.depthX, H * R.depthY); cx.strokeStyle = '#2c0b19'; cx.lineWidth = H * R.shadow; cx.stroke(L.path); cx.restore();
        cx.strokeStyle = '#26121d'; cx.lineWidth = H * R.face; cx.stroke(L.path);
      }
      if (lit > 0) {
        var part = lit >= 1 ? L.path : self.facePath(L, lit * L.denseMax * 1.02);
        var gr = cx.createLinearGradient(0, L.base - L.g.A, 0, L.base + L.g.D);
        gr.addColorStop(0, FACE[0]); gr.addColorStop(0.45, self.o.faceColor || FACE[1]); gr.addColorStop(1, FACE[2]);
        cx.strokeStyle = gr; cx.lineWidth = H * R.face; cx.stroke(part);
        cx.strokeStyle = 'rgba(124,31,61,.5)'; cx.lineWidth = H * R.groove; cx.stroke(part);
      }
    });
    var rS = H * R.socket, rg = s.glass.width / 2 / d, rh = s.halo.width / 2 / d, on = [];
    this.bulbs.forEach(function (b) {
      var lv = st.level ? st.level(b) : 0;
      if (lv > 0 || st.faces) { cx.fillStyle = '#2b0c1a'; cx.beginPath(); cx.arc(b.x, b.y, rS, 0, 6.2832); cx.fill(); }
      if (lv > 0) { on.push([b, lv]); cx.globalAlpha = Math.min(1, lv); cx.drawImage(s.glass, b.x - rg, b.y - rg, rg * 2, rg * 2); cx.globalAlpha = 1; }
      else if (st.glint && hash(b.k + 7) < (st.glintShare || 1)) {
        cx.fillStyle = 'rgba(120,146,230,' + st.glint + ')'; cx.beginPath(); cx.arc(b.x - rS * 0.3, b.y - rS * 0.3, rS * 0.35, 0, 6.2832); cx.fill();
      }
    });
    cx.globalCompositeOperation = 'lighter';
    on.forEach(function (e) { var b = e[0], r = rh * (e[1] > 1 ? 1.25 : 1); cx.globalAlpha = Math.min(1, e[1]) * 0.6; cx.drawImage(s.halo, b.x - r, b.y - r, r * 2, r * 2); });
    if (st.bloomL && bs > 0) {                         // the write: each letter's glow rises with its own face
      this.letterBloom().forEach(function (e, i) {
        var k = e ? st.bloomL(self.letters[i]) * bs : 0;
        if (k > 0) { cx.globalAlpha = Math.min(1, k); cx.drawImage(e.c, e.x, e.y, e.w, e.h); }
      });
    } else if (st.bloom > 0 && bs > 0) { cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = Math.min(1, st.bloom * bs); cx.drawImage(this.bloomLayer(), 0, 0); cx.setTransform(d, 0, 0, d, 0, 0); }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    if (st.reflect && this.o.reflection) this.reflection(cx);
  };

  Marquee.prototype.bloomLayer = function () {
    if (this.cache.bloom) return this.cache.bloom;
    var d = this.dpr, c = canvas(this.cv.width, this.cv.height), x = c.getContext('2d'), s = this.spr.bloom, r = s.width / 2 / d;
    x.scale(d, d); x.globalCompositeOperation = 'lighter';
    this.bulbs.forEach(function (b) { x.drawImage(s, b.x - r, b.y - r, r * 2, r * 2); });
    // fade the glow out towards the canvas edges so it never shows a hard rectangle
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in';
    var fx = x.createLinearGradient(0, 0, c.width, 0); fx.addColorStop(0, 'rgba(0,0,0,0)'); fx.addColorStop(0.08, '#000'); fx.addColorStop(0.92, '#000'); fx.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = fx; x.fillRect(0, 0, c.width, c.height);
    var fy = x.createLinearGradient(0, 0, 0, this.baseY * d * 1.12); fy.addColorStop(0, 'rgba(0,0,0,0)'); fy.addColorStop(0.18, '#000'); fy.addColorStop(0.9, '#000'); fy.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = fy; x.fillRect(0, 0, c.width, c.height);
    return (this.cache.bloom = c);
  };
  /* the same bloom, split per letter at half resolution (it is a soft glow, so nothing is lost).
     The write fades each letter's glow in with its face; one shared layer would show a blurred
     pre-image of the letters that are not lit yet. Entries are { c, x, y, w, h } in CSS px. */
  Marquee.prototype.letterBloom = function () {
    if (this.cache.lb) return this.cache.lb;
    var d = this.dpr, q = d / 2, s = this.spr.bloom, r = s.width / 2 / d, W = this.cv.width, Hc = this.cv.height, by = this.baseY;
    return (this.cache.lb = this.letters.map(function (L) {
      if (!L.bulbs || !L.bulbs.length) return null;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      L.bulbs.forEach(function (b) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x); y1 = Math.max(y1, b.y); });
      x0 -= r; y0 -= r; x1 += r; y1 += r;
      var c = canvas((x1 - x0) * q, (y1 - y0) * q), x = c.getContext('2d');
      x.setTransform(q, 0, 0, q, -x0 * q, -y0 * q); x.globalCompositeOperation = 'lighter';
      L.bulbs.forEach(function (b) { x.drawImage(s, b.x - r, b.y - r, r * 2, r * 2); });
      x.setTransform(q / d, 0, 0, q / d, -x0 * q, -y0 * q); x.globalCompositeOperation = 'destination-in';   // canvas px from here
      var fx = x.createLinearGradient(0, 0, W, 0); fx.addColorStop(0, 'rgba(0,0,0,0)'); fx.addColorStop(0.08, '#000'); fx.addColorStop(0.92, '#000'); fx.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = fx; x.fillRect(0, 0, W, Hc);
      var fy = x.createLinearGradient(0, 0, 0, by * d * 1.12);
      fy.addColorStop(0, 'rgba(0,0,0,0)'); fy.addColorStop(0.18, '#000'); fy.addColorStop(0.9, '#000'); fy.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = fy; x.fillRect(0, 0, W, Hc);
      return { c: c, x: x0, y: y0, w: c.width / q, h: c.height / q };
    }));
  };

  Marquee.prototype.reflection = function (cx) {   // pre-rendered once from the lit sign, quarter-res = free blur
    var d = this.dpr, by = this.baseY, h = this.H * R.reflect, c = this.cv;
    if (!this.cache.refl) {
      var q = 0.25, src = canvas(c.width * q, by * d * q); src.getContext('2d').drawImage(c, 0, 0, c.width, by * d, 0, 0, src.width, src.height);
      var r = canvas(c.width, h * d), x = r.getContext('2d'), sh = h * d * q / 0.7;
      x.translate(0, r.height); x.scale(1, -1); x.drawImage(src, 0, src.height - sh, src.width, sh, 0, 0, r.width, r.height);
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in';
      var g = x.createLinearGradient(0, 0, 0, r.height); g.addColorStop(0, 'rgba(0,0,0,.24)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.fillRect(0, 0, r.width, r.height); this.cache.refl = r;
    }
    cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(this.cache.refl, 0, Math.round((by + this.H * 0.04) * d)); cx.restore();
  };

  /* ---- high-level states used by peak.js ------------------------------------ */
  Marquee.prototype.hidden = function () { this.paint({ glint: 0.14, glintShare: 0.12 }); };
  Marquee.prototype.blink = function (share, seed) {         // filament test on a melody note
    this.paint({ level: function (b) { return hash(b.k * 31 + seed) < share ? 0.35 : 0; }, glint: 0.1, glintShare: 0.12 });
  };
  Marquee.prototype.writeFrame = function (t, T) {           // t seconds into a write of T seconds
    var n = this.letters.length, per = Math.min(0.45, T * 0.6), self = this;
    function start(i) { return n <= 1 ? 0 : i * (T - per) / (n - 1); }
    function lit(L) { return Math.max(0, Math.min(1, (t - start(L.i)) / per)); }
    this.paint({
      lit: lit,
      level: function (b) { var u = t - (start(b.li) + b.d / self.letters[b.li].maxD * per); return u < 0 ? 0 : u < 0.05 ? 1 : u < 0.09 ? 0.25 : 1; },
      bloomL: function (L) { return 0.45 * lit(L); }    // ramps to .45, letter by letter
    });
  };
  /* the write played backwards: the last bulb lit is the first to go out (the curtain) */
  Marquee.prototype.unwriteFrame = function (t, T) { this.writeFrame(Math.max(0, T - t), T); };
  /* steady state; chase = 0|1|2 or -1. With the cache option, the first paint of each state is
     copied offscreen and every later one is a clearRect plus one drawImage. */
  Marquee.prototype.litFrame = function (opts) {
    var ch = opts && opts.chase != null ? opts.chase : -1, fl = opts && opts.flicker;
    var bloom = opts && opts.bloom != null ? opts.bloom : 0.55, key = this.o.cache && !fl ? ch + '|' + bloom : null;
    if (key && this.lit[key]) {
      var cv = this.cv, cx = cv.getContext('2d');
      cx.setTransform(1, 0, 0, 1, 0, 0); cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
      cx.clearRect(0, 0, cv.width, cv.height); cx.drawImage(this.lit[key], 0, 0);
      return;
    }
    this.paint({
      lit: function () { return 1; },
      level: function (b) { if (fl && fl.li === b.li && fl.off) return 0.15; return ch < 0 ? 1 : (b.k % 3 === ch ? 1.15 : 0.82); },
      bloom: bloom, reflect: true
    });
    if (key && this.cv.width > 0) { var c = canvas(this.cv.width, this.cv.height); c.getContext('2d').drawImage(this.cv, 0, 0); this.lit[key] = c; }
  };
  Marquee.prototype.staticFrame = function (bloom) { this.litFrame({ chase: -1, bloom: bloom == null ? 0.3 : bloom }); };
  Marquee.prototype.blank = function () {
    var cx = this.cv.getContext('2d');
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, this.cv.width, this.cv.height);
  };
  Marquee.prototype.letterBoxes = function () { return (this.letters || []).map(function (L) { return L.box; }); };
  /* the letter boxes in viewport px, through the canvas's on-screen rect (shot transforms included).
     merge = one box per line (the union of its letters), so a clear zone has no gaps between letters */
  Marquee.prototype.viewportBoxes = function (merge) {
    if (!this.wCss || !this.hCss) return [];
    var r = this.cv.getBoundingClientRect(), kx = r.width / this.wCss, ky = r.height / this.hCss, bx = this.letterBoxes();
    if (merge) {
      var by = {};
      (this.letters || []).forEach(function (L) {
        var b = L.box, u = by[L.line];
        if (!u) { by[L.line] = { x: b.x, y: b.y, r: b.x + b.w, b: b.y + b.h }; return; }
        u.x = Math.min(u.x, b.x); u.y = Math.min(u.y, b.y); u.r = Math.max(u.r, b.x + b.w); u.b = Math.max(u.b, b.y + b.h);
      });
      bx = Object.keys(by).map(function (k) { var u = by[k]; return { x: u.x, y: u.y, w: u.r - u.x, h: u.b - u.y }; });
    }
    return bx.map(function (b) { return { x: r.left + b.x * kx, y: r.top + b.y * ky, w: b.w * kx, h: b.h * ky }; });
  };
  Marquee.prototype.signRect = function () {
    var bx = this.viewportBoxes();
    if (!bx.length) return null;
    var l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    bx.forEach(function (q) { l = Math.min(l, q.x); t = Math.min(t, q.y); r = Math.max(r, q.x + q.w); b = Math.max(b, q.y + q.h); });
    if (typeof root.DOMRect === 'function') return new root.DOMRect(l, t, r - l, b - t);
    return { x: l, y: t, left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
  };
  /* look options that need no rebuild (reflection, bloomScale): drop the frame caches only */
  Marquee.prototype.set = function (look) {
    var o = this.o;
    Object.keys(look || {}).forEach(function (k) { o[k] = look[k]; });
    this.lit = {}; delete this.cache.refl;
    if (this.bloomScale() > 0 && this.bulbs && this.bulbs.length) { this.bloomLayer(); this.letterBloom(); }
  };
  Marquee.prototype.destroy = function () {
    this.cache = {}; this.lit = {}; this.letters = []; this.bulbs = [];
    this.cv.width = 0; this.cv.height = 0;
  };

  Marquee.R = R; Marquee.FONT = FONT; Marquee.layout = layout; Marquee.graphemes = graphemes;
  Marquee.fontString = function (px) { return fontAt(px); };
  BDAY.Marquee = Marquee;
})(window);
