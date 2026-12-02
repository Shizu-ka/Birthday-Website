/* js/core/fx.js · BDAY.fx, the one particle canvas (SPEC 6.5.6, 4.7). Viewport CSS px everywhere.
   It draws only while something is alive, on the clock's single loop; nothing runs at rest. */
(function (BDAY) {
  'use strict';
  var MAX = 400, AMB = [14, 18, 40], TWO_PI = Math.PI * 2;
  var cv = null, g = null, dpr = 1, W = 0, H = 0, offLoop = null;
  var parts = [], still = [], lightSrc = null, keep = null;
  var COLS = [[222, 168, 82], [232, 87, 123], [100, 174, 234], [255, 241, 214]], colCache = {};
  var WARM = [255, 178, 91], SMOKE = [157, 161, 188], halo = null;

  function U() { return BDAY.util; }
  function reduced() { return !!BDAY.env.reducedMotion; }
  function hex(v, d) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(v || '').trim());
    if (!m) return d;
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function lightAt(x, y) {
    if (!lightSrc) return 1;
    var dx = (x - lightSrc.x) / (lightSrc.rx || 1), dy = (y - lightSrc.y) / (lightSrc.ry || 1);
    return U().clamp(1.15 - Math.sqrt(dx * dx + dy * dy), 0.1, 1);
  }
  function mix(c, k) {
    return [Math.round(AMB[0] + (c[0] - AMB[0]) * k), Math.round(AMB[1] + (c[1] - AMB[1]) * k), Math.round(AMB[2] + (c[2] - AMB[2]) * k)];
  }
  /* foil keeps some of its colour away from the sign (a .5 floor; smoke keeps the room's .1) */
  function flakeStyle(ci, light) {
    var q = Math.round(Math.max(light, 0.5) * 12), key = ci + '|' + q, s = colCache[key];
    if (!s) {
      var c = mix(COLS[ci], q / 12);
      s = colCache[key] = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.4 + 0.6 * q / 12).toFixed(2) + ')';
    }
    return s;
  }
  function inKeep(x, y) {
    if (!keep) return false;
    for (var i = 0; i < keep.length; i++) {
      var r = keep[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
    }
    return false;
  }
  /* SPEC 4.7: keep = smoothstep(0, 24 px, distance to the nearest clear-zone rect) */
  function keepK(x, y) {
    if (!keep) return 1;
    var m = Infinity;
    for (var i = 0; i < keep.length; i++) {
      var r = keep[i], dx = Math.max(r.x - x, 0, x - r.x - r.w), dy = Math.max(r.y - y, 0, y - r.y - r.h);
      m = Math.min(m, Math.sqrt(dx * dx + dy * dy));
    }
    if (m >= 24) return 1;
    var u = m / 24;
    return u * u * (3 - 2 * u);
  }
  function room(n) { return Math.max(0, Math.min(n, MAX - parts.length)); }
  function group() {
    var grp = { fadeLeft: 0, fadeMs: 0, dead: false };
    grp.handle = {
      stop: function (fadeMs) {
        if (grp.dead) return;
        if (fadeMs > 0) { grp.fadeMs = grp.fadeLeft = fadeMs; } else grp.dead = true;
      },
      alive: function () { return !grp.dead && parts.some(function (p) { return p.grp === grp; }); }
    };
    return grp;
  }
  var DEAD = { stop: function () {}, alive: function () { return false; } };

  function resize() {
    if (!cv) return;
    W = window.innerWidth || 1;
    H = window.innerHeight || 1;
    dpr = Math.min(window.devicePixelRatio || 1, BDAY.perf.dprCap());
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    paint();
  }
  function ensure() { if (!offLoop && cv) offLoop = BDAY.clock.frame(step); }

  /* ---- per-kind update (dt in seconds) and draw ---- */
  function upd(p, s) {
    p.age += s * 1000;
    if (p.kind === 'flake') {
      if (p.vy < 0 || !p.flutter) {
        p.vy += 1100 * s;
        p.vx -= p.vx * 0.6 * s;
        p.vy -= p.vy * 0.6 * s;
        if (p.vy > 0) p.flutter = true;
      } else {
        p.vy += (p.vt - p.vy) * Math.min(1, 3 * s);
        p.vx -= p.vx * 1.5 * s;
        p.x += Math.sin(p.phi * 0.5) * 28 * s;
      }
      p.x += p.vx * s;
      p.y += p.vy * s;
      p.rot += p.vr * s;
      p.phi += p.vphi * s;
      return p.y < H + 40;
    }
    if (p.kind === 'spark') {
      p.px = p.x; p.py = p.y;
      p.vy += 900 * s;
      p.x += p.vx * s;
      p.y += p.vy * s;
      return p.age < p.life;
    }
    if (p.kind === 'mote') {
      p.x += p.vx * s; p.y += p.vy * s;
      var r = p.rect;
      if (p.x < r.x) p.x += r.w; else if (p.x > r.x + r.w) p.x -= r.w;
      if (p.y < r.y) p.y += r.h; else if (p.y > r.y + r.h) p.y -= r.h;
      return true;
    }
    if (p.kind === 'smoke') {
      if (p.age < p.emitMs && p.age - p.lastEmit >= 40) {
        p.lastEmit = p.age;
        if (p.ph0 == null) { p.ph0 = p.rnd() * TWO_PI; p.rise = 40 + p.rnd() * 20; } // one phase + rise per thread
        p.pts.push({ age: 0, ph: p.ph0 - p.age / 1000 * 1.2, rise: p.rise, life: 1600 + p.rnd() * 600 });
      }
      p.pts.forEach(function (q) { q.age += s * 1000; });
      p.pts = p.pts.filter(function (q) { return q.age < q.life; });
      return p.age < p.emitMs || p.pts.length > 0;
    }
    return p.age < p.life; // ember, puff
  }
  function draw(p, a) {
    if (p.kind === 'flake') {
      var kk = keepK(p.x, p.y);
      if (kk <= 0) return;
      var c = Math.cos(p.rot), sn = Math.sin(p.rot), sy = Math.max(0.08, Math.abs(Math.cos(p.phi)));
      g.globalAlpha = a * kk;
      g.fillStyle = flakeStyle(p.ci, lightAt(p.x, p.y));
      g.setTransform(dpr * c, dpr * sn, -dpr * sn * sy, dpr * c * sy, dpr * p.x, dpr * p.y);
      g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      return;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (p.kind === 'spark') {
      var k = 1 - p.age / p.life;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = a * k;
      g.strokeStyle = k > 0.5 ? '#FFF1D6' : '#FFB25B';
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(p.px, p.py); g.lineTo(p.x, p.y); g.stroke();
      g.globalCompositeOperation = 'source-over';
    } else if (p.kind === 'ember') {
      var e = 1 - p.age / p.life;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = a * e * e;
      g.drawImage(halo, p.x - 12, p.y - 12, 24, 24);
      g.fillStyle = '#FFB25B';
      g.beginPath(); g.arc(p.x, p.y, 1.6, 0, TWO_PI); g.fill();
      g.globalCompositeOperation = 'source-over';
    } else if (p.kind === 'mote') {
      g.globalAlpha = a * (0.18 + 0.22 * (0.5 + 0.5 * Math.sin(p.age / 700 + p.tw)));
      g.fillStyle = '#FFF1D6';
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, TWO_PI); g.fill();
    } else if (p.kind === 'puff') {
      var u = p.age / p.life;
      g.globalAlpha = a * 0.28 * (1 - u);
      g.fillStyle = 'rgb(157,161,188)';
      for (var i = 0; i < 5; i++) {
        g.beginPath();
        g.arc(p.x + Math.cos(i * 1.3) * 10 * u, p.y - 18 * u - i * 3, 4 + 18 * u, 0, TWO_PI);
        g.fill();
      }
    } else if (p.kind === 'smoke') drawSmoke(p, a);
  }
  function drawSmoke(p, a) {
    var pts = p.pts, prev = null;
    g.lineCap = 'round';
    for (var i = 0; i < pts.length; i++) {
      var q = pts[i], t = q.age / 1000;
      var x = p.x + Math.sin(t * 3.9 + q.ph) * Math.min(10, 8 * t), y = p.y - q.rise * t;
      if (prev) {
        var k = 1 - q.age / q.life, lit = lightAt(x, y), c = lightSrc ? [
          Math.round(SMOKE[0] + (WARM[0] - SMOKE[0]) * lit), Math.round(SMOKE[1] + (WARM[1] - SMOKE[1]) * lit),
          Math.round(SMOKE[2] + (WARM[2] - SMOKE[2]) * lit)] : SMOKE;
        g.globalAlpha = a * 0.34 * k * (lightSrc ? 0.35 + 0.65 * lit : 1);
        g.strokeStyle = 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
        g.lineWidth = 1 + 4 * Math.min(1, t / 1.6);
        g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(x, y); g.stroke();
      }
      prev = { x: x, y: y };
    }
  }
  function paint() {
    if (!g) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.clearRect(0, 0, cv.width, cv.height);
    still.forEach(function (p) { draw(p, 1); });
    parts.forEach(function (p) { draw(p, p.grp && p.grp.fadeMs ? Math.max(0, p.grp.fadeLeft / p.grp.fadeMs) : 1); });
    g.globalAlpha = 1;
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  function step(dtMs) {
    var s = Math.min(dtMs, 100) / 1000, groups = [];
    parts = parts.filter(function (p) {
      var grp = p.grp;
      if (grp && grp.dead) return false;
      if (grp && grp.fadeMs && groups.indexOf(grp) < 0) groups.push(grp);
      return upd(p, s);
    });
    groups.forEach(function (grp) {
      grp.fadeLeft -= dtMs;
      if (grp.fadeLeft <= 0) grp.dead = true;
    });
    parts = parts.filter(function (p) { return !(p.grp && p.grp.dead); });
    paint();
    if (parts.length) return true;
    offLoop = null;
    return false;
  }

  function flake(rnd, x, y, vx, vy) {
    return { kind: 'flake', age: 0, x: x, y: y, vx: vx, vy: vy, w: 5 + rnd() * 3, h: 9 + rnd() * 4,
      rot: rnd() * TWO_PI, vr: (rnd() - 0.5) * 7, phi: rnd() * TWO_PI, vphi: 4 + rnd() * 5,
      vt: 60 + rnd() * 50, ci: Math.floor(rnd() * COLS.length) % COLS.length, flutter: false };
  }
  function add(list, grp) {
    list.forEach(function (p) { p.grp = grp; parts.push(p); });
    ensure();
    return grp.handle;
  }

  BDAY.fx = {
    init: function (canvas) {
      cv = canvas || null;
      g = cv && cv.getContext ? cv.getContext('2d') : null;
      if (!g) { cv = null; return; }
      COLS = [hex(U().token('--c-foil'), COLS[0]), hex(U().token('--c-surprise'), COLS[1]),
        hex(U().token('--c-sky'), COLS[2]), hex(U().token('--c-wick'), COLS[3])];
      WARM = hex(U().token('--c-tungsten'), WARM);
      SMOKE = hex(U().token('--c-smoke'), SMOKE);
      halo = document.createElement('canvas');
      halo.width = halo.height = 48;
      var hg = halo.getContext('2d'), grd = hg.createRadialGradient(24, 24, 0, 24, 24, 24);
      grd.addColorStop(0, 'rgba(255,214,150,.95)'); grd.addColorStop(0.35, 'rgba(255,178,91,.45)'); grd.addColorStop(1, 'rgba(255,178,91,0)');
      hg.fillStyle = grd; hg.fillRect(0, 0, 48, 48);
      resize();
      BDAY.on('resize', resize);
      BDAY.on('perf', resize);
    },
    light: function (src) {
      lightSrc = src && isFinite(src.x) && isFinite(src.y) ? { x: +src.x, y: +src.y, rx: Math.max(1, +src.rx || 1), ry: Math.max(1, +src.ry || 1) } : null;
      if (!offLoop) paint();
    },
    keepOut: function (rects) {
      keep = Array.isArray(rects) && rects.length ? rects.filter(function (r) { return r && isFinite(r.x) && isFinite(r.y); }) : null;
      if (!offLoop) paint();
    },
    confetti: function (o) {
      o = o || {};
      if (!cv || reduced()) return DEAD;
      var n = room(Math.min(o.count == null ? BDAY.perf.budget('flakes') : o.count, BDAY.perf.budget('flakes') || 0));
      var rnd = U().rng(o.seed == null ? 7 : o.seed), power = o.power == null ? 1 : o.power, list = [], v0 = Math.sqrt(2 * 1100 * H);
      for (var i = 0; i < n; i++) {
        var sp = power * v0 * (0.95 + rnd() * 0.3), x, y, ang;
        if (o.origin && typeof o.origin === 'object') {
          x = +o.origin.x; y = +o.origin.y; ang = (rnd() - 0.5) * 1.2;
        } else if (o.origin === 'bottom') {
          x = W / 2 + (rnd() - 0.5) * 40; y = H + 10; ang = (rnd() - 0.5) * 0.9; sp *= 0.8;
        } else {
          /* the bottom corners on a phone; on a wide screen the cannons move in toward the sign
             (still each on its own side), so the burst arcs through its light, not the dark margins */
          var left = i % 2 === 0, half = W > H ? Math.min(W / 2 + 10, Math.max(H * 0.62 + 10, W * 0.43)) : W / 2 + 10;
          x = left ? W / 2 - half : W / 2 + half; y = H + 10; ang = (0.07 + rnd() * 0.31) * (left ? 1 : -1); // 68–86° above horizontal (4.7)
        }
        list.push(flake(rnd, x, y, Math.sin(ang) * sp, -Math.cos(ang) * sp));
      }
      return add(list, group());
    },
    sprinkle: function (o) {
      o = o || {};
      if (!cv) return;
      var n = Math.min(o.count == null ? BDAY.perf.budget('flakes') : o.count, MAX), rnd = U().rng(o.seed == null ? 7 : o.seed);
      still = [];
      for (var i = 0, tries = 0; still.length < n && tries < n * 4; tries++, i++) {
        var p = flake(rnd, rnd() * W, H * (0.04 + rnd() * 0.92), 0, 0);
        if (!inKeep(p.x, p.y)) still.push(p);
      }
      if (!offLoop) paint();
    },
    sparks: function (o) {
      o = o || {};
      if (!cv || reduced() || !isFinite(o.x) || !isFinite(o.y)) return;
      var n = room(Math.min(o.count == null ? BDAY.perf.budget('sparks') : o.count, BDAY.perf.budget('sparks'))), list = [];
      var power = o.power == null ? 1 : o.power;
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = power * (120 + Math.random() * 300);
        list.push({ kind: 'spark', age: 0, life: 250 + Math.random() * 350, x: +o.x, y: +o.y, px: +o.x, py: +o.y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
      }
      add(list, group());
    },
    embers: function (o) {
      o = o || {};
      if (!cv || reduced() || !Array.isArray(o.points)) return DEAD;
      var life = o.lifeMs == null ? 1200 : o.lifeMs;
      return add(o.points.slice(0, room(o.points.length)).map(function (pt) {
        return { kind: 'ember', age: 0, life: life, x: +pt.x, y: +pt.y };
      }), group());
    },
    smoke: function (o) {
      o = o || {};
      if (!cv || reduced() || !isFinite(o.x) || !isFinite(o.y) || !room(1)) return DEAD;
      var life = o.lifeMs == null ? 3500 : o.lifeMs;
      return add([{ kind: 'smoke', age: 0, x: +o.x, y: +o.y, pts: [], lastEmit: -40, emitMs: Math.max(400, life - 1700),
        rnd: U().rng(o.seed == null ? Math.floor(o.x * 7 + o.y) : o.seed) }], group());
    },
    dust: function (o) {
      o = o || {};
      var r = o.rect, n = o.count == null ? BDAY.perf.budget('dust') : o.count;
      if (!cv || reduced() || !r || !(r.w > 0) || !(r.h > 0)) return DEAD;
      n = room(Math.min(n, BDAY.perf.budget('dust')));
      if (!n) return DEAD;
      var list = [];
      for (var i = 0; i < n; i++) {
        list.push({ kind: 'mote', age: 0, rect: { x: +r.x, y: +r.y, w: +r.w, h: +r.h }, x: r.x + Math.random() * r.w,
          y: r.y + Math.random() * r.h, vx: (Math.random() - 0.5) * 12, vy: (Math.random() - 0.6) * 8,
          r: 0.6 + Math.random(), tw: Math.random() * TWO_PI });
      }
      return add(list, group());
    },
    puff: function (o) {
      o = o || {};
      if (!cv || reduced() || !isFinite(o.x) || !isFinite(o.y) || !room(1)) return;
      add([{ kind: 'puff', age: 0, life: 400, x: +o.x, y: +o.y }], group());
    },
    clear: function () {
      parts = [];
      still = [];
      if (offLoop) { offLoop(); offLoop = null; }
      paint();
    },
    count: function () { return parts.length + still.length; }
  };
})(window.BDAY = window.BDAY || {});
