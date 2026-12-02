/* js/scenes/peak.js · scene 5 "peak": blackout, then her name in lights (SPEC 2.5, 4.3–4.10).
   Owns the one BDAY.Marquee on the .shot-table__sign canvas, --sign-cap / --sign-foot on the
   table shot, the cross-scene interface BDAY.sign (6.6.4) and BDAY.state.peak.
   Timing: design ms on BDAY.clock; the sung cues read the song clock in the frame loop. */
(function (BDAY) {
  'use strict';
  var BUSY = /^(blackout|sing|writing)$/;
  var C = null, shotEl = null, btn = null, cv = null, title = null, made = null, fwd = null;
  var m = null, text = '', built = false, lastSz = null, pending = null;
  var fontsDone = false, probedDone = false, dipUntil = -1, reached = false, lateDone = false, early = false;
  var want = { kind: 'hidden' }, anim = null, run = null, conf = null, sprinkled = false;
  var readyP = null, readyFn = null, signInfo = null;

  function U() { return BDAY.util; }
  function fault(err) { BDAY.util.fault('scene:peak', err); }
  function guard(fn) {
    return function () { try { return fn.apply(null, arguments); } catch (err) { fault(err); return undefined; } };
  }
  function newReady() { readyP = new Promise(function (r) { readyFn = r; }); }
  function beat() { var b = BDAY.cfg && BDAY.cfg.music ? +BDAY.cfg.music.beat : NaN; return b >= 0.3 && b <= 1.2 ? b : 0.673; }
  function reducedNow() { return !!(BDAY.env && BDAY.env.reducedMotion); }
  function isLand() { try { return matchMedia('(orientation: landscape) and (max-height: 500px)').matches; } catch (e) { return false; } }
  newReady();

  /* ---- sizes (4.3 step 3) and the look from the perf layer (4.8) ---- */
  function sizes() {
    var cw = document.documentElement.clientWidth || window.innerWidth || 390, ih = window.innerHeight || 844;
    var g = parseFloat(U().token('--gutter')) || 16;
    if (isLand()) return { maxWidth: Math.max(160, Math.floor(0.6 * cw - 2 * g)), maxCap: 0.2 * ih, maxCap2: 0.16 * ih, minCap: 22, land: true };
    var phone = cw < 760, short = ih <= 700, vw = window.innerWidth || cw;
    var cap = phone ? Math.min(140, 0.17 * ih) : short ? 0.24 * ih : 210, cap2 = phone ? 110 : short ? 0.2 * ih : 170;
    /* short screens (360 x 640, a 390 x 664 phone under Safari's bars, 1366 x 657 / 1280 x 720 laptops): the
       sign + table column is taller than the shot, so cake.js lifts the table into the sign and the candles
       cross the letters. Shrink the caps until the candle tips clear the baseline: one line never below 60 %
       (a smaller cap2 simply lets Marquee.layout keep one line). The shot is hidden when the sign builds, so
       this mirrors base.css: the shot's padding, cake width min(58vw, 34dvh, 340) on a phone and
       clamp(220, min(22vw, 30vh), 320) on desktop, height 1.24 x width. The sign box is 1.96 H (+ 1.2 H per
       extra line), the table overlaps it by 0.5 H, the candle tips sit 0.14 x the cake slot down. */
    var room = (innerOf(ih) - 0.86 * 1.24 * (phone ? Math.min(0.58 * vw, 0.34 * ih, 340) :
      Math.min(320, Math.max(220, Math.min(0.22 * vw, 0.3 * ih)))) - 16);
    var fit = room / 1.42;
    if (fit < cap) cap *= Math.max(0.6, fit / cap);
    cap2 = Math.min(cap2, Math.max(22, room / 2.62));
    return { maxWidth: phone ? cw : Math.min(860, cw - 2 * g), maxCap: cap, maxCap2: cap2, minCap: 22, land: false, room: room };
  }
  /* the table shot's content height: its own padding (chrome, safe areas, dock reserve) when it resolves */
  function innerOf(ih) {
    var pt = NaN, pb = NaN;
    try { var cs = shotEl && getComputedStyle(shotEl); if (cs) { pt = parseFloat(cs.paddingTop); pb = parseFloat(cs.paddingBottom); } } catch (e) { /* mirror */ }
    if (!(pt >= 0) || !(pb >= 0)) { pt = (parseFloat(U().token('--chrome-h')) || 48) + 16; pb = parseFloat(U().token('--dock-h')) || 176; }
    return ih - pt - pb;
  }
  /* an accent on the second line widens the pitch past 1.2 H (MARÍA under JOSÉ): re-fit the two-line cap once */
  function refit(sz) {
    if (!m || sz.land || !(sz.room > 0) || m.lines.length < 2) return 0;
    var need = m.hCss - 0.54 * m.H;
    if (need <= sz.room + 1) return 0;
    return Math.max(22, m.H * sz.room / need - 0.5);
  }
  function lookOf(sz) {
    var P = BDAY.perf;
    return { budget: P.budget('bulbs'), dprCap: P.dprCap(), cache: P.tier === 'high', band: true,
      reflection: P.allows('reflection') && !sz.land && !reducedNow(),
      bloomScale: !P.allows('bloom') ? 0 : P.level >= 1 ? 0.5 : 1 };
  }
  function sameSize(a, b) {
    return !!a && !!b && a.land === b.land && a.maxWidth === b.maxWidth && Math.abs(a.maxCap - b.maxCap) < 0.5 &&
      Math.abs(a.maxCap2 - b.maxCap2) < 0.5;
  }

  /* ---- the build: fonts first, then the real tier, then a quiet moment (4.3 steps 2 and 5) ---- */
  function build() {
    if (!C || !cv || !BDAY.Marquee) return false;
    var sz = sizes(), o = lookOf(sz);
    Object.keys(sz).forEach(function (k) { o[k] = sz[k]; });
    stopAnim();
    pending = null;
    if (!text) { built = true; if (readyFn) { readyFn(); readyFn = null; } return true; }
    try {
      if (!m) m = new BDAY.Marquee(cv, text, o);
      else { m.o = o; m.text = text; m.build(); }
      var c2 = refit(sz);
      if (c2) { o.maxCap2 = c2; m.build(); }
    } catch (err) { fault(err); m = null; return false; }
    built = true;
    broken = false;
    lastSz = sz;
    shotEl.style.setProperty('--sign-cap', Math.round(m.H * 10) / 10 + 'px');
    shotEl.style.setProperty('--sign-foot', Math.round(m.H * 5) / 10 + 'px');
    signInfo = { H: Math.round(m.H), lines: m.lines.length, bulbs: m.bulbs.length, w: m.wCss, dpr: m.dpr, reflection: !!o.reflection, land: !!sz.land };
    if (BDAY.state.peak) BDAY.state.peak.sign = signInfo;
    ringVars();
    paintWant();
    geometry();
    if (readyFn) { readyFn(); readyFn = null; }
    return true;
  }
  function finalTier() {
    var p = BDAY.params || {};
    return probedDone || !!p.tier || (!!p.scene && p.scene !== 'dark');
  }
  function tryBuild(force) {
    if (built || !C) return;
    if (!force) {
      if (!fontsDone || !finalTier()) return;
      var p = BDAY.params || {}, deep = !!p.scene && p.scene !== 'dark' && !BDAY.director.current();
      if (!deep && BDAY.clock.now() > dipUntil) return;
    }
    /* forced before the faces settled (a quick roll on a deep link): the fallback face is sampled
       now, and the sign is rebuilt once when Bungee Hairline lands (fonts:late covers only the
       faces that miss the 3 s timeout) */
    early = !fontsDone;
    build();
  }
  function rebuild() {
    if (!built || !m) return;
    if (anim || (run && C.isCurrent() && BUSY.test(C.phase() || ''))) { pending = true; return; }
    build();
    if (run && C.isCurrent() && run.lit && !run.settled) jumpToSettled();
    else if (run && C.isCurrent() && run.enc) endEncore();
  }
  function flush() { if (pending && !anim && !(run && C.isCurrent() && BUSY.test(C.phase() || ''))) rebuild(); }

  /* ---- what the sign shows: one steady state, painted on change only (4.8 rule 1) ---- */
  function look(kind) { if (BDAY.state.peak) BDAY.state.peak.look = kind; }
  /* every paint goes through here: a fault is logged once and never stops the show's cues */
  var broken = false;
  function paint(fn) {
    if (broken || !m || !built || !m.letters || !m.letters.length) return;
    try { fn(m); } catch (err) { broken = true; fault(err); }
  }
  function paintWant() {
    var w = want;
    look(w.kind === 'chase' ? 'chase-' + w.step : w.kind === 'glow' ? 'glow-' + w.bloom : w.kind);
    paint(function (s) {
      if (w.kind === 'hidden') s.hidden();
      else if (w.kind === 'blank') s.blank();
      else if (w.kind === 'glow') s.staticFrame(w.bloom);
      else if (w.kind === 'lit') s.litFrame({ chase: -1, bloom: 0.55 });
      else if (w.kind === 'chase') s.litFrame({ chase: w.step });
    });
  }
  function show(kind, arg) {
    stopAnim();
    want = { kind: kind, bloom: kind === 'glow' ? (arg == null ? 0.3 : +arg) : null, step: kind === 'chase' ? arg : null };
    paintWant();
  }
  function stopAnim() {
    var a = anim;
    if (!a) return;
    anim = null;
    if (a.tid) BDAY.clock.cancel(a.tid);
    if (a.off) a.off();
    if (a.done) a.done();
  }
  /* the focus ring hugs the letters (4 px outside them), never the empty canvas margins */
  function ringVars() {
    if (!m || !btn) return;
    var bx = m.letterBoxes(), l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    if (!bx.length) return;
    bx.forEach(function (q) { l = Math.min(l, q.x); t = Math.min(t, q.y); r = Math.max(r, q.x + q.w); b = Math.max(b, q.y + q.h); });
    l = Math.max(6, l); r = Math.min(m.wCss - 6, r); t = Math.max(6, t); b = Math.min(m.hCss - 6, b);
    btn.style.setProperty('--peak-ring-x', Math.round(l) + 'px');
    btn.style.setProperty('--peak-ring-y', Math.round(t) + 'px');
    btn.style.setProperty('--peak-ring-w', Math.round(r - l) + 'px');
    btn.style.setProperty('--peak-ring-h', Math.round(b - t) + 'px');
  }
  function signBox() {
    if (m && built && m.letters && m.letters.length) return m.signRect();
    return null;
  }
  /* spill, light source and clear zone follow the sign's on-screen box (4.7) */
  function geometry() {
    var box = signBox();
    if (!box || !(box.width > 0)) return;
    BDAY.room.place({ spill: { x: box.left + box.width / 2, y: box.top + box.height / 2, rx: 0.8 * box.width, ry: 1.6 * box.height } });
    if (!run || !C.isCurrent()) return;
    positionTitle();
    if (run.clunked) {
      BDAY.fx.light({ x: box.left + box.width / 2, y: box.top + 0.6 * box.height, rx: 0.55 * window.innerWidth, ry: 0.42 * window.innerHeight });
      BDAY.fx.keepOut(lockup());
    }
  }
  function grow(r, k) { return { x: r.left - k, y: r.top - k, w: r.width + 2 * k, h: r.height + 2 * k }; }
  /* the clear zone (4.7): the title's line boxes and the sign, + 8 px. fx.keepOut is a plain
     point-in-rect test (no 24 px fade), so the sign goes in as one box per line: per-letter boxes
     would leave 5–11 px corridors between the letters where whole flakes are drawn */
  function lockup() {
    var out = m ? m.viewportBoxes(true).map(function (b) { return { x: b.x - 8, y: b.y - 8, w: b.w + 16, h: b.h + 16 }; }) : [];
    if (title && !title.hidden && title.firstChild) {
      try {
        var rg = document.createRange();
        rg.selectNodeContents(title);
        Array.prototype.forEach.call(rg.getClientRects(), function (r) { if (r.width > 0) out.push(grow(r, 8)); });
      } catch (e) { /* the sign boxes still hold */ }
    }
    return out;
  }

  /* ---- BDAY.sign (6.6.4): the only way other scenes touch the sign ---- */
  function msToBeat() {
    var el = BDAY.audio && BDAY.audio.el, at = BDAY.cfg.music && BDAY.cfg.music.nameAt, B = beat();
    if (!el || el.paused || typeof at !== 'number') return 0;
    var ph = (((el.currentTime - at) / B) % 1 + 1) % 1, ms = (1 - ph) * B * 1000;
    return ms >= B * 1000 - 1 ? 0 : Math.round(ms / BDAY.clock.scale);
  }
  function chaseOnce() {
    if (!m || !built || !m.letters.length || reducedNow()) { if (built) show('glow', 0.3); return Promise.resolve(); }
    stopAnim();
    var a = {}, k = 0, B = beat() * 1000;
    anim = a;
    return new Promise(function (resolve) {
      a.done = resolve;
      var end = function () {
        if (anim === a) anim = null;
        want = { kind: 'glow', bloom: 0.3 };
        try { paintWant(); } catch (err) { fault(err); }
        resolve();
        flush();
      };
      var step = function () {
        if (anim !== a) return;
        try {
          if (k < 3) { want = { kind: 'chase', step: k }; paintWant(); k += 1; a.tid = BDAY.clock.after(B, step); return; }
        } catch (err) { fault(err); }
        end();   // the caller's Promise always settles, even after a fault
      };
      a.tid = BDAY.clock.after(msToBeat(), step);
    });
  }
  function off(o) {
    o = o || {};
    var rev = o.reverse !== false && !reducedNow(), T = o.ms != null && isFinite(o.ms) ? Math.max(0, +o.ms) : rev ? 2 * beat() * 1000 : 0;
    stopAnim();
    if (!m || !built || !m.letters.length) { want = { kind: 'blank' }; return Promise.resolve(); }
    var a = {};
    anim = a;
    return new Promise(function (resolve) {
      a.done = resolve;
      var finish = function () {
        if (anim !== a) return;
        anim = null;
        want = { kind: 'blank' };
        try { paintWant(); } catch (err) { fault(err); }
        resolve();
        flush();
      };
      if (!rev || !(T > 0)) { if (T > 0) a.tid = BDAY.clock.after(T, finish); else finish(); return; }
      var t0 = BDAY.clock.now();
      look('off');
      a.tid = BDAY.clock.after(0, guard(function () {   // subscribed from a timer turn (see loop())
        a.tid = 0;
        if (anim !== a) return;
        a.off = BDAY.clock.frame(function (dt, now) {
          if (anim !== a) return false;
          var u = now - t0;
          if (u >= T) { finish(); return false; }
          paint(function (s) { s.unwriteFrame(u / 1000, T / 1000); });
          if (broken) { finish(); return false; }
          return true;
        });
      }));
    });
  }
  BDAY.sign = {
    box: function () { return signBox(); },
    hidden: function () { show('hidden'); },
    glow: function (bloom) { show('glow', bloom == null ? 0.3 : bloom); },
    chaseOnce: function () { try { return chaseOnce(); } catch (err) { fault(err); return Promise.resolve(); } },
    off: function (o) { try { return off(o); } catch (err) { fault(err); return Promise.resolve(); } },
    blank: function () { show('blank'); }
  };
  Object.defineProperty(BDAY.sign, 'ready', { enumerable: true, get: function () { return readyP; } });

  /* ---- the title, the dock, the sign button ---- */
  function textTop(el) {
    try {
      var rg = document.createRange(), t = Infinity;
      rg.selectNodeContents(el);
      Array.prototype.forEach.call(rg.getClientRects(), function (r) { if (r.width > 0) t = Math.min(t, r.top); });
      return t < Infinity ? t : null;
    } catch (e) { return null; }
  }
  /* The title's bottom edge sits 0.44 H below the canvas top (the tile's lockup), so it lies across
     the tops of the letters. Short screens (360 × 640, landscape phones, short laptops) can leave no
     room for it between the chrome and the sign: it is then scaled from its bottom edge, sliding down
     over the top quarter of the letters only when scaling to .75 is not enough (its Midnight outline
     reads over lit bulbs, 3.4 rule 5), so her name stays readable under it. */
  var titleK = 1;
  function positionTitle() {
    if (!title || !m || !built || !m.hCss || !C.ui || title.hidden) return;
    if (title.getAnimations) { try { title.getAnimations().forEach(function (a) { a.finish(); }); } catch (e) { /* ignore */ } }
    var cr = cv.getBoundingClientRect(), ur = C.ui.getBoundingClientRect();
    if (!(cr.width > 0) || !(ur.height > 0)) return;
    var k = cr.height / m.hCss, cap = cr.top + m.H * BDAY.Marquee.R.head * k, y = cap + 0.02 * m.H * k;
    var put = function (yy, kk) {
      titleK = kk;
      title.style.setProperty('--peak-title-k', String(Math.round(kk * 1000) / 1000));
      title.style.setProperty('--peak-title-b', Math.round(ur.bottom - yy) + 'px');
    };
    title.style.setProperty('--peak-title-l', Math.round(cr.left - ur.left) + 'px');
    title.style.setProperty('--peak-title-w', Math.round(cr.width) + 'px');
    put(y, 1);
    /* text rects are the font's content boxes; Shrikhand's ink starts ~0.25 em below their top */
    var chrome = document.querySelector('.chrome'), fs = parseFloat(getComputedStyle(title).fontSize) || 48;
    var lim = (chrome ? chrome.getBoundingClientRect().bottom : 0) + 2 - 0.2 * fs, top = textTop(title);
    if (top === null || top >= lim) return;
    /* her name is the hero: the title first shrinks (to .75) where it stands, then slides down over
       the top row of bulbs (at most .25 H), and only then shrinks further (never below .6) */
    var h = y - top, room = cap + 0.25 * m.H * k - lim, fit = (y - lim) / h, K1 = 0.75;
    if (fit >= K1) { put(y, fit); return; }
    if (K1 * h <= room) { put(lim + K1 * h, K1); return; }
    var kk = Math.max(0.6, room / h);
    put(Math.min(lim + kk * h, cap + 0.6 * m.H * k), kk);
  }
  function landTitle(animate) {
    if (!title || title.classList.contains('is-on')) return;
    if (!BDAY.ui.text(title, 'peak.title')) return;
    title.classList.add('is-on');
    if (!animate) return;
    if (reducedNow()) U().animate(title, [{ opacity: 0 }, { opacity: 1 }], { ms: 200, reduced: 'run', fill: 'none' });
    else {
      U().animate(title, [{ opacity: 0, scale: String(0.92 * titleK), translate: '0 8px' }, { opacity: 1, scale: String(titleK), translate: '0 0' }],
        { ms: 500, easing: U().EASE.spring || 'cubic-bezier(.2,.9,.2,1.15)', fill: 'none' });
    }
  }
  function titleOff() {
    if (!title) return;
    if (title.getAnimations) { try { title.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) { /* ignore */ } }
    title.classList.remove('is-on');
  }
  function quietSign() {
    if (!btn) return;
    btn.disabled = true;
    btn.setAttribute('aria-hidden', 'true');
    btn.removeAttribute('aria-disabled');
  }
  function liveSign() {
    btn.disabled = false;
    btn.removeAttribute('aria-hidden');
    btn.removeAttribute('aria-disabled');
  }
  function resetUi() {
    titleOff();
    if (made) made.hidden = true;
    if (fwd) fwd.hidden = true;
    quietSign();
  }
  function srLine() {
    var c = BDAY.cfg, n = String(c.name || '').replace(/\s+/g, ' ').trim();
    if (n.normalize) n = n.normalize('NFC');
    try { n = n.toLocaleUpperCase(c.locale); } catch (e) { n = n.toUpperCase(); }
    return BDAY.t(c.lights && c.lights !== n ? 'peak.srCustom' : 'peak.sr');
  }
  function stateFor(timeline, reason, B, nameAt) {
    BDAY.state.peak = { timeline: timeline, reason: reason || null, B: B, nameAt: nameAt == null ? null : nameAt, chase: -1, encores: 0,
      t1: null, clunkCT: null, clunkDelta: null, panicked: false, sign: signInfo };
    return BDAY.state.peak;
  }

  /* ---- the peak's timeline (2.5, 4.6). t = 0 is the cut from the last flame. ---- */
  function songT() { var el = BDAY.audio.el; return el ? el.currentTime || 0 : 0; }
  function uOf(r, now) { return r.sung && r.sc ? r.sc.t() : (now - r.t1) / 1000; }
  /* a host without byte ranges (and some in-app browsers) cannot seek: the song is then not
     where the cue needs it, so the sung bar is off and the plain path runs instead */
  function landed(r) { var t = songT(); return t > r.from - 0.25 && t < r.from + 2; }
  function startSong(r) {
    if (run !== r || r.started || !r.sung || r.clunked) return;
    r.started = true;
    BDAY.audio.start(r.from).then(guard(function (ok) {
      if (run === r && (!ok || !landed(r))) fallBack(r, ok ? 'seek' : 'start');
    }));
  }
  /* the sung cue is off: silence, then the plain clunk at 1.2 s (or at once when that has passed) */
  function fallBack(r, why) {
    if (run !== r || !r.sung || r.clunked) return;
    r.sung = false;
    BDAY.state.peak.timeline = 'plain';
    BDAY.state.peak.reason = why;
    var el = BDAY.audio.el;
    if (r.started && el && !el.paused) BDAY.audio.hush(0);
    C.at(reducedNow() ? 300 : 1200, function () { clunk(r); });
  }
  function clunk(r) {
    if (run !== r || r.clunked) return;
    r.clunked = true;
    r.t1 = BDAY.clock.now();
    r.blinkUntil = 0;
    var ps = BDAY.state.peak;
    ps.t1 = Math.round(r.t1 - r.t0);
    if (r.sung) { var ct = songT(); ps.clunkCT = Math.round(ct * 1000) / 1000; ps.clunkDelta = Math.round((ct - r.nameAt) * 1000); }
    BDAY.sfx.play('clunk');
    U().vibrate([30, 40, 70]);
    geometry();
    BDAY.room.cue('sign', { ms: reducedNow() ? 200 : 2 * r.B * 1000 });
    if (!r.sung) BDAY.audio.start(0);
    C.phase('writing');
    want = { kind: 'lit' };
    look('write');
    if (reducedNow() || !m || !m.letters || !m.letters.length) goLit(r);
    else paint(function (s) { s.writeFrame(0, 2 * r.B); });
  }
  function goLit(r) {
    if (run !== r || r.lit) return;
    r.lit = true;
    want = { kind: 'lit' };
    C.phase('lit');
    var s = srLine();
    if (s) BDAY.ui.say(s);
    if (pending) { rebuild(); return; }   // a resize waited for lit: new size, then straight to settled
    paintWant();
    landTitle(true);
  }
  function goConfetti(r) {
    if (run !== r || r.conf) return;
    r.conf = true;
    geometry();
    if (reducedNow()) { BDAY.fx.sprinkle({ count: Math.ceil(BDAY.perf.budget('flakes') / 2), seed: 7 }); sprinkled = true; }
    else {
      r.chase = true;
      soon(function () { if (run === r) { conf = BDAY.fx.confetti({ origin: 'corners', seed: 7 }); BDAY.sfx.play('pop'); } });
    }
    r.timers.push(C.after(1500, function () { wishMade(r); }));
    r.timers.push(C.after(2100, function () { settle(r); }));
  }
  function wishMade(r) {
    if (run !== r || !made.hidden) return;
    var w = BDAY.show.wishTime || U().now();
    if (BDAY.ui.text(made, 'peak.wishMade', { time: U().fmtTime(w) }, { say: true })) BDAY.ui.show(made);
  }
  function settle(r) {
    if (run !== r || r.settled) return;
    r.settled = true;
    wishMade(r);
    liveSign();
    BDAY.ui.chrome.mode('dim');
    C.phase('settled');
    BDAY.ui.show(fwd, { focus: true });
  }
  /* a resize (or reduced motion switched on) after the write: straight to the end state, no confetti */
  function jumpToSettled() {
    var r = run;
    if (!r || r.settled || !C.isCurrent() || !r.lit) return;
    r.timers.forEach(function (id) { C.cancel(id); });
    r.timers = [];
    r.conf = true;
    r.chase = !reducedNow();
    r.step = -1;
    if (!r.chase) { want = { kind: 'lit' }; paintWant(); }
    landTitle(false);
    geometry();
    settle(r);
  }
  function writer(u, T) { return function (s) { s.writeFrame(u, T); }; }
  function blinker(k) { return function (s) { s.blink(0.04 * k, k); }; }
  function chaseU(r, now) {
    if (!r.sung) return (now - r.t1) / 1000;
    if (!r.wall) {
      var ct = songT(), A = BDAY.audio;
      var live = r.sc && r.sc.source === 'song' && A.state() === 'playing' && !A.userPaused && !(r.lastCT !== null && ct < r.lastCT - 0.5);
      if (live) { r.lastCT = ct; r.lastU = r.sc.t(); r.lastAt = now; return r.lastU; }
      /* she paused it, it looped or it stalled: the beat continues on the show clock for good */
      r.wall = { u: r.lastU !== null ? r.lastU : r.sc ? r.sc.t() : 0, at: r.lastU !== null ? r.lastAt : now };
    }
    return r.wall.u + (now - r.wall.at) / 1000;
  }
  function chaseStep(r, now) {
    var s = ((Math.floor(chaseU(r, now) / r.B) % 3) + 3) % 3;
    if (s === r.step) return;
    r.step = s;
    want = { kind: 'chase', step: s };
    paintWant();
    BDAY.state.peak.chase = s;
  }
  function tick(dt, now) {
    var r = run;
    if (!r || !C.isCurrent()) return false;
    if (r.enc) { encTick(r, now); return true; }
    if (!r.clunked) {
      if (r.blinkUntil && now >= r.blinkUntil) { r.blinkUntil = 0; want = { kind: 'blank' }; paintWant(); }
      if (r.sung && r.started) {
        if (!r.advanced && BDAY.audio.state() === 'playing' && songT() > r.from + 0.01) {
          r.advanced = true;
          r.sc = BDAY.audio.clock(r.nameAt);
          C.phase('sing');
        }
        if (r.advanced) {
          var u0 = r.sc.t();
          if (u0 >= 0) clunk(r);
          else if (!reducedNow() && m && m.letters && m.letters.length) {
            for (var k = 3; k >= 1; k--) {   // the filament test on "BIRTH", "day", "dear"
              if (u0 >= -(4 - k) * r.B && r.blinked < k) { r.blinked = k; paint(blinker(k)); look('blink-' + k); r.blinkUntil = now + 90; break; }
            }
          }
        }
      }
      if (!r.clunked) return true;
    }
    var u = uOf(r, now), B = r.B;
    if (!r.lit) {
      if (u >= 2 * B) goLit(r);
      else if (!r.panic && m && m.letters && m.letters.length) {
        if (dt * BDAY.clock.scale > 50) {      // panic (4.8): three frames over 50 ms → straight to lit
          if (++r.slow >= 3) { r.panic = true; BDAY.state.peak.panicked = true; paintWant(); }
        } else r.slow = 0;
        if (!r.panic) paint(writer(Math.max(0, u), 2 * B));
      }
    }
    if (r.lit && !r.conf && u >= 6 * B) goConfetti(r);
    if (r.chase) chaseStep(r, now);
    else if (r.settled) { r.loop = null; return false; }   // reduced motion: nothing left to watch until an encore
    return true;
  }
  /* clock.js starts a second rAF chain when clock.frame() is called from inside a frame callback
     (loop() clears its handle before running the subscribers), and both chains then run every
     subscriber until the loop empties. So every frame subscription here (the tick, fx's loop behind
     confetti, the curtain's unwrite) is made from a timer turn, never from inside a frame. */
  function loop(r) { if (run === r && !r.loop) r.loop = C.frame(tick); }
  function soon(fn) { return C.after(0, fn); }

  /* ---- the encore: hidden 300 ms, clunk, the 2B write, a puff, back to the chase (≥ 1.65 s) ---- */
  function encore() {
    var r = run;
    if (!r || !r.settled || r.enc || C.phase() !== 'settled') return;
    r.enc = { at: BDAY.clock.now(), t1: 0, lit: false };
    BDAY.state.peak.encores += 1;
    btn.setAttribute('aria-disabled', 'true');
    C.phase('encore');
    show('hidden');
    BDAY.room.set({ spill: 0.1 }, { ms: reducedNow() ? 0 : 120 });
    loop(r);
  }
  function encTick(r, now) {
    var e = r.enc, B = r.B;
    if (now - e.at < 300) return;
    if (!e.t1) {
      e.t1 = now;
      look('write');
      BDAY.sfx.play('clunk');
      U().vibrate([30, 40, 70]);
      BDAY.room.set({ spill: 1 }, { ms: reducedNow() ? 200 : 2 * B * 1000 });
      if (reducedNow() || !m || !m.letters || !m.letters.length) { e.lit = true; want = { kind: 'lit' }; paintWant(); }
    }
    var u = (now - e.t1) / 1000;
    if (u < 2 * B) { if (!e.lit) paint(writer(u, 2 * B)); return; }
    endEncore(true);
  }
  function endEncore(puff) {
    var r = run;
    if (!r || !r.enc) return;
    r.enc = null;
    if (r.chase) r.step = -1;
    else { want = { kind: 'lit' }; paintWant(); }
    if (puff && !reducedNow()) soon(function () { BDAY.fx.confetti({ origin: 'bottom', count: 30 }); });
    btn.removeAttribute('aria-disabled');
    C.phase('settled');
    flush();
  }

  /* ---- page-lifetime listeners: quiet moments, rebuilds, perf, reduced motion ---- */
  function onSceneExit(d) {
    if (!d || d.to === 'dark' || d.via !== 'dip') return;
    dipUntil = BDAY.clock.now() + 520;           // the dimmer is up: building here is invisible
    BDAY.clock.after(40, guard(function () { tryBuild(d.to === 'cake'); }));
  }
  function onSceneEnter(d) { if (d && !built && /^(cake|peak|card|curtain)$/.test(d.id)) tryBuild(true); }
  function onResize() {
    if (!built || !m) return;
    if (sameSize(sizes(), lastSz)) { geometry(); return; }
    rebuild();
  }
  function onFontsLate(d) {
    if (d && d.family === 'Shrikhand') { geometry(); return; }
    if (!d || d.family !== 'Bungee Hairline' || lateDone || reached || !built) return;
    lateDone = true;
    rebuild();
  }
  function quietNow() { return !anim && !(run && C.isCurrent() && (BUSY.test(C.phase() || '') || run.enc)); }
  function onPerf() {
    if (!built || !m) return;
    var o = lookOf(lastSz || sizes());
    if (Math.abs(Math.min(o.dprCap || 2, window.devicePixelRatio || 1) - m.dpr) > 0.01) { rebuild(); return; }
    m.set({ reflection: o.reflection, bloomScale: o.bloomScale, cache: o.cache });
    if (quietNow()) paintWant();
  }
  function onReduced() {
    var r = run;
    if (m && built) m.set({ reflection: lookOf(lastSz || sizes()).reflection });
    if (r && C.isCurrent() && reducedNow()) {
      if (r.enc) endEncore(false);
      if (r.clunked && !r.lit) goLit(r);
      if (r.lit && !r.settled) jumpToSettled();
      if (r.chase) { r.chase = false; want = { kind: 'lit' }; }
    } else if (r && C.isCurrent() && r.conf && !r.chase) {   // motion allowed again: back to the chase
      r.chase = true;
      r.step = -1;
      loop(r);
    }
    if (quietNow()) paintWant();
  }
  function small() {
    if (!text) return;
    var lay = BDAY.Marquee.layout(text, { maxWidth: 390, maxCap: Math.min(140, 0.17 * 844), maxCap2: 110 });
    if (lay.H < 48) BDAY.notes.add('signSmall');
  }

  /* ---- the scene ---- */
  function mount(root, ctx) {
    C = ctx;
    text = String(BDAY.cfg.lights || '');
    shotEl = ctx.shot('table');
    var slot = shotEl.querySelector('.shot-table__sign');
    cv = U().el('canvas', { class: 'peak-canvas', width: '0', height: '0', 'aria-hidden': 'true' });
    btn = U().el('button', { type: 'button', class: 'sign', 'data-action': 'encore', disabled: true, 'aria-hidden': 'true',
      'aria-label': ctx.t('peak.encore') || 'ui.peak.encore' }, cv);
    slot.appendChild(btn);
    title = U().el('h2', { class: 'display peak-title' });
    BDAY.ui.text(title, 'peak.title');
    made = U().el('p', { class: 'direction peak-made', hidden: true });
    fwd = BDAY.ui.tape('peak.openCard', 'open-card');   // re-labelled on enter (lights-off with no cards)
    ctx.ui.insertBefore(title, ctx.dock);
    ctx.dock.appendChild(made);
    ctx.dock.appendChild(fwd);
    ctx.action('open-card', function () { ctx.next(); });
    ctx.action('lights-off', function () { ctx.next(); });
    ctx.action('encore', encore);
    stateFor(null, null, beat(), null);
    ctx.listen(BDAY, 'scene:exit', onSceneExit);
    ctx.listen(BDAY, 'scene:enter', onSceneEnter);
    var later = U().debounce(onResize, 250);
    /* the title is anchored to the old layout until the rebuild: re-seat it at once (cheap), rebuild later */
    ctx.listen(BDAY, 'resize', function () { if (built && m) geometry(); later(); });
    ctx.listen(window, 'resize', function () { if (built && m && title.classList.contains('is-on') && C.isCurrent()) positionTitle(); });
    ctx.listen(BDAY, 'fonts:late', onFontsLate);
    ctx.listen(BDAY, 'perf', onPerf);
    ctx.listen(BDAY, 'reduced', onReduced);
    var face = BDAY.fonts.load(BDAY.Marquee.fontString(100), text + 'H');
    Promise.all([BDAY.fonts.ready, face]).then(guard(function (res) {
      fontsDone = true;
      small();
      if (built && early && res[1] && !reached && !lateDone) { early = false; lateDone = true; rebuild(); }
      else tryBuild();
    }));
    Promise.resolve(BDAY.perf.probed).then(guard(function () { probedDone = true; tryBuild(); }));
  }
  function enter(ctx) {
    var f = ctx.forward(), s = BDAY.audio.sync(), B = s.B >= 0.3 && s.B <= 1.2 ? s.B : beat(), red = reducedNow();
    fwd.setAttribute('data-action', f.action);
    BDAY.ui.label(fwd, f.label);
    stopAnim();
    resetUi();
    if (conf) { conf.stop(0); conf = null; }
    reached = true;
    var r = run = { sung: !!s.sing, B: B, nameAt: s.nameAt, from: (s.nameAt || 0) - 4 * B, t0: ctx.entry.t0 || BDAY.clock.now(),
      timers: [], seek: null, wantStart: false, started: false, advanced: false, blinked: 0, blinkUntil: 0, clunked: false,
      lit: false, conf: false, settled: false, chase: false, step: -1, slow: 0, panic: false, enc: null, sc: null,
      wall: null, lastCT: null, lastU: null, lastAt: 0, t1: 0 };
    stateFor(r.sung ? 'sung' : 'plain', s.reason, B, s.nameAt);
    /* t = 0: black, silent, the chrome away, the shot back from the wish's push-in */
    var el = BDAY.audio.el;
    if (el && !el.paused) BDAY.audio.hush(0);
    BDAY.room.cue('black', { ms: 0 });
    BDAY.ui.chrome.mode('off');
    if (shotEl.classList.contains('is-pushed')) BDAY.director.shotState('table', 'normal', { ms: 0 });
    if (!built || pending) build();
    show('blank');
    positionTitle();
    if (r.sung) {
      BDAY.audio.seek(r.from).then(guard(function (ok) {
        if (run !== r) return;
        r.seek = ok = !!ok && landed(r);
        if (!ok) fallBack(r, 'seek'); else if (r.wantStart) startSong(r);
      }));
      var go = red ? 300 : 900;   // engines start 50–300 ms late, so the first note lands by 1.2 s
      ctx.at(go, function () { r.wantStart = true; if (r.seek === true) startSong(r); });
      ctx.at(go + 900, function () { if (!r.advanced) fallBack(r, 'stall'); });
    } else ctx.at(red ? 300 : 1200, function () { clunk(r); });
    soon(function () { loop(r); });   // the cut can arrive from inside a frame (the hold completing)
  }
  function exit() {
    run = null;
    stopAnim();
    if (conf) { conf.stop(400); conf = null; }
    if (sprinkled) { BDAY.fx.sprinkle({ count: 0 }); sprinkled = false; }
    BDAY.fx.light(null);
    BDAY.fx.keepOut(null);
    quietSign();
    show('glow', 0.3);
  }
  function reset(ctx, kind) {
    run = null;
    stopAnim();
    resetUi();
    if (conf) { conf.stop(0); conf = null; }
    sprinkled = false;
    reached = false;
    if (kind === 'replay') signInfo = null;   // destroyed below; the next dip builds a new sign
    stateFor(null, null, beat(), null);
    if (kind === 'replay') {
      if (m) m.destroy();
      built = false;
      pending = null;
      want = { kind: 'hidden' };
      newReady();
    } else show('hidden');
  }
  function prepare() {
    want = { kind: 'glow', bloom: 0.3 };
    paintWant();
    BDAY.director.shotState('table', 'receded', { ms: 0 });
    stateFor(null, 'prepared', beat(), null);
  }

  BDAY.scene('peak', {
    phases: ['blackout', 'sing', 'writing', 'lit', 'settled', 'encore'],
    entry: { action: 'blow', label: 'cake.hold', via: 'cut' },
    shot: 'table',
    mount: mount, enter: enter, exit: exit, reset: reset, prepare: prepare
  });
})(window.BDAY = window.BDAY || {});
