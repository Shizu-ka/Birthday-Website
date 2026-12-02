/* js/core/clock.js · BDAY.clock (pausable show clock, one rAF loop) and BDAY.perf (SPEC 6.5.3, 4.8) */
(function (BDAY) {
  'use strict';
  var noop = function () {};
  var scale = BDAY.params && BDAY.params.fast ? 0.25 : 1;
  function realNow() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function fault(err) { BDAY.util.fault('clock', err); }

  var origin = realNow(), hiddenTotal = 0, hiddenAt = 0, paused = false;
  function now() { return ((paused ? hiddenAt : realNow()) - origin - hiddenTotal) / scale; }

  /* ---- timers: one real setTimeout for the earliest due timer; frozen while hidden ---- */
  var timers = [], nextId = 1, handle = 0;
  function schedule() {
    if (handle) { clearTimeout(handle); handle = 0; }
    if (paused || !timers.length) return;
    var due = Infinity;
    for (var i = 0; i < timers.length; i++) if (timers[i].due < due) due = timers[i].due;
    handle = setTimeout(tick, Math.max(0, (due - now()) * scale));
  }
  function tick() {
    handle = 0;
    var n = now() + 0.5;
    var ready = timers.filter(function (t) { return t.due <= n; }).sort(function (a, b) { return a.due - b.due; });
    ready.forEach(function (tm) {
      if (timers.indexOf(tm) < 0) return; // cancelled by an earlier callback
      if (tm.every) tm.due = Math.max(tm.due + tm.every, now()); else timers.splice(timers.indexOf(tm), 1);
      try { tm.fn(); } catch (err) { fault(err); }
    });
    schedule();
  }
  function add(ms, fn, every) {
    if (typeof fn !== 'function') return 0;
    ms = Math.max(0, +ms || 0);
    var id = nextId++;
    timers.push({ id: id, due: now() + ms, fn: fn, every: every ? Math.max(16, ms) : 0 });
    schedule();
    return id;
  }
  function cancel(id) {
    for (var i = 0; i < timers.length; i++) {
      if (timers[i].id === id) { timers.splice(i, 1); schedule(); return; }
    }
  }

  /* ---- the single requestAnimationFrame loop ---- */
  var subs = [], raf = 0, lastReal = 0, fresh = true;
  function startLoop() {
    if (!raf && !paused && subs.length && window.requestAnimationFrame) { fresh = true; raf = requestAnimationFrame(loop); }
  }
  function loop() {
    raf = 0;
    var real = realNow(), dtReal = fresh ? 16.7 : real - lastReal;
    if (!fresh) watch(dtReal);
    lastReal = real;
    var dt = dtReal / scale, n = now();
    if (fresh) dt = Math.min(dt, 50);
    fresh = false;
    var list = subs.slice();
    for (var i = 0; i < list.length; i++) {
      var s = list[i], r;
      if (s.dead) continue;
      try { r = s.fn(dt, n); } catch (err) { fault(err); }
      if (r === false) s.dead = true;
    }
    subs = subs.filter(function (s) { return !s.dead; });
    if (subs.length && !paused) raf = requestAnimationFrame(loop);
  }
  function frame(fn) {
    if (typeof fn !== 'function') return noop;
    var s = { fn: fn, dead: false };
    subs.push(s);
    startLoop();
    return function () { s.dead = true; };
  }

  /* ---- perf: tier, degrade level, frame stats (budgets: SPEC 4.8 table) ---- */
  var BUDGET = { bulbs: [180, 260, 320], flakes: [90, 140, 180], sparks: [16, 18, 18], dust: [20, 24, 28] };
  var hist = [], slow = 0, probeState = 'idle', probeStep = 0, resolveProbed = noop;
  var perf = {
    tier: 'high', level: 0, frameMs: 16.7,
    probed: new Promise(function (r) { resolveProbed = r; }),
    dprCap: function () { return perf.level >= 2 ? 1 : perf.tier === 'low' ? 1.5 : 2; },
    budget: function (key) {
      var row = BUDGET[key];
      if (!row) return 0;
      var w = window.innerWidth || 390, v = row[w < 600 ? 0 : w < 1024 ? 1 : 2];
      if (perf.tier === 'low') {
        v = key === 'bulbs' ? Math.round(v * 0.6) : key === 'flakes' ? Math.round(v / 2) : key === 'sparks' ? 10 : 0;
      }
      if (key === 'flakes' && perf.level >= 2) v = Math.round(v / 2);
      return v;
    },
    allows: function (f) {
      if (f === 'reflection') return perf.tier === 'high' && perf.level === 0;
      if (f === 'bloom') return perf.level < 2;
      if (f === 'dust') return perf.tier === 'high';
      return true;
    }
  };
  function publish() {
    BDAY.state.tier = perf.tier;
    BDAY.state.perfLevel = perf.level;
    BDAY.emit('perf', { tier: perf.tier, level: perf.level });
  }
  function watch(ms) {
    hist.push(ms);
    if (hist.length > 30) hist.shift();
    var sum = 0;
    for (var i = 0; i < hist.length; i++) sum += hist[i];
    perf.frameMs = Math.round(sum / hist.length * 10) / 10;
    if (ms > 24) {
      if (++slow >= 30 && perf.level < 2) { perf.level += 1; slow = 0; publish(); }
    } else slow = 0;
  }
  function settleProbe(state) { probeState = state; resolveProbed(); }
  /* the tier probe (4.8 rule 7): a sign-sized workload for 60 frames; any action aborts it */
  function runProbe() {
    if (probeState !== 'waiting') return;
    if (BDAY.state.step !== probeStep) { settleProbe('aborted'); return; }
    probeState = 'running';
    var w = Math.max(240, Math.min(document.documentElement.clientWidth || 390, 760)), h = Math.round(w * 0.45);
    var c = document.createElement('canvas'), g = c.getContext('2d');
    if (!g) { settleProbe('skipped'); return; }
    c.width = w * 2; c.height = h * 2;
    var spr = document.createElement('canvas'), sg = spr.getContext('2d');
    spr.width = spr.height = 48;
    var grd = sg.createRadialGradient(24, 24, 0, 24, 24, 24);
    grd.addColorStop(0, 'rgba(255,254,248,1)'); grd.addColorStop(0.4, 'rgba(255,178,91,.6)'); grd.addColorStop(1, 'rgba(255,178,91,0)');
    sg.fillStyle = grd; sg.fillRect(0, 0, 48, 48);
    var bloom = document.createElement('canvas');
    bloom.width = c.width; bloom.height = c.height;
    bloom.getContext('2d').drawImage(spr, 0, 0, c.width, c.height);
    var n = perf.budget('bulbs'), frames = 0, last = 0, iv = [];
    frame(function () {
      if (probeState !== 'running') return false;
      if (BDAY.state.step !== probeStep) { settleProbe('aborted'); return false; }
      var t = realNow();
      if (last) iv.push(t - last);
      last = t;
      g.clearRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'lighter';
      for (var i = 0; i < n; i++) {
        var x = (i * 53 + frames * 7) % c.width, y = (i * 29) % c.height;
        g.drawImage(spr, x, y, 14, 14);
        g.drawImage(spr, x - 20, y - 20, 54, 54);
      }
      g.globalCompositeOperation = 'source-over';
      g.drawImage(bloom, 0, 0);
      if (++frames < 60) return true;
      iv.sort(function (a, b) { return a - b; });
      var median = iv[Math.floor(iv.length / 2)] || 0;
      var slowN = iv.filter(function (x) { return x > 34; }).length;
      if (median > 20 || slowN >= iv.length * 0.1) { perf.tier = 'low'; publish(); }
      settleProbe('done');
      return false;
    });
  }

  function onVisibility() {
    var hide = document.hidden === true;
    if (hide === paused) return;
    var root = document.documentElement;
    if (hide) {
      hiddenAt = realNow();
      paused = true;
      if (handle) { clearTimeout(handle); handle = 0; }
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      root.classList.add('is-hidden');
      BDAY.util.animate.pauseAll(true);
      BDAY.emit('visibility', { hidden: true });
    } else {
      BDAY.util.animate.pauseAll(false);
      root.classList.remove('is-hidden');
      hiddenTotal += realNow() - hiddenAt;
      paused = false;
      startLoop();
      schedule();
      BDAY.emit('visibility', { hidden: false });
    }
  }

  BDAY.clock = {
    scale: scale, now: now,
    after: function (ms, fn) { return add(ms, fn, false); },
    every: function (ms, fn) { return add(ms, fn, true); },
    cancel: cancel,
    wait: function (ms) { return new Promise(function (r) { add(ms, r, false); }); },
    frame: frame,
    /* boot: the visibility listener, the initial tier, the probe trigger */
    init: function () {
      document.addEventListener('visibilitychange', onVisibility);
      var p = BDAY.params || {};
      if (p.tier) perf.tier = p.tier;
      else {
        var mem = navigator.deviceMemory, cores = navigator.hardwareConcurrency;
        perf.tier = (mem && mem <= 2) || (cores && cores <= 2) ? 'low' : 'high';
      }
      BDAY.state.tier = perf.tier;
      BDAY.state.perfLevel = perf.level;
      if (p.tier) { settleProbe('forced'); return; }
      var offPhase = BDAY.on('phase', function (d) {
        offPhase();
        if (d && d.scene === 'dark' && d.phase === 'ready') {
          probeState = 'waiting';
          probeStep = BDAY.state.step;
          add(1000, runProbe, false);
        }
        else settleProbe('skipped');
      });
    }
  };
  Object.defineProperty(BDAY.clock, 'paused', { enumerable: true, get: function () { return paused; } });
  BDAY.perf = perf;
})(window.BDAY = window.BDAY || {});
