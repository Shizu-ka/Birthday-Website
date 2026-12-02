/* js/scenes/dark.js · scene 1 `dark`: the dark room, the gate (SPEC 2.1, 7.2 · WP1 gate-and-record).
   One object in the room: the cord. Drag it down (released at 46 px or more it fires), tap it (a 48 px
   auto-pull) or press Enter / Space on it; every path ends in the button's own click (BDAY.ui.trigger).
   The optional countdown lock lives here too: a coiled cord, then the knot slips at midnight. */
(function (BDAY) {
  'use strict';
  var R = {};
  var S = { pulled: false, held: false, dragY: 0, len: 1, stopCount: null, cancelHint: null, minute: 0, mode: '', modeChanged: false, seq: [] };
  var FIRE = 46, AUTO = 48;
  /* where the cord hangs (a share of the width, snapped between two bulbs) and the moon pool, per layout */
  var CORD_AT = { phone: 0.8, wide: 0.66, land: 0.76 };
  var MOON = {
    phone: { x: '14%', y: '9%', w: '46%', h: '19%' },
    wide: { x: '31%', y: '12%', w: '25%', h: '36%' },
    land: { x: '27%', y: '16%', w: '30%', h: '48%' }
  };
  /* static art (physical materials only: brass, cotton cord) */
  var BRASS = '<stop offset="0" stop-color="#FFF3DC"/><stop offset=".28" stop-color="#D9B480"/>' +
    '<stop offset=".72" stop-color="#8A6239"/><stop offset="1" stop-color="#4B331F"/>';
  var BEAD_PATH = 'c4.6 0 8 4.9 8 12.2 0 7.4-3.6 11.8-8 11.8s-8-4.4-8-11.8c0-7.3 3.4-12.2 8-12.2z';
  var BEAD = '<svg viewBox="0 0 56 72" aria-hidden="true" focusable="false"><defs>' +
    '<radialGradient id="dark-bead-halo"><stop offset="0" style="stop-color:var(--c-tungsten)" stop-opacity=".26"/>' +
    '<stop offset=".5" style="stop-color:var(--c-tungsten)" stop-opacity=".07"/><stop offset="1" style="stop-color:var(--c-tungsten)" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="dark-bead-brass" cx=".34" cy=".3" r=".8">' + BRASS + '</radialGradient></defs>' +
    '<circle cx="28" cy="37" r="27" fill="url(#dark-bead-halo)"/>' +
    '<path d="M28 24.5' + BEAD_PATH + '" fill="url(#dark-bead-brass)"/>' +
    '<ellipse cx="28" cy="25.3" rx="2.3" ry=".9" fill="#4B331F"/>' +
    '<path d="M24.4 31c.6-2.1 1.6-3.3 2.8-3.8" stroke="#FFF3DC" stroke-opacity=".75" stroke-width="1.2" stroke-linecap="round" fill="none"/></svg>';
  var COIL = '<svg viewBox="0 0 32 80" aria-hidden="true" focusable="false"><defs>' +
    '<radialGradient id="dark-coil-brass" cx=".34" cy=".3" r=".8">' + BRASS + '</radialGradient></defs>' +
    '<g fill="none" stroke="currentColor" stroke-linecap="round">' +
    '<path d="M16 0v8" stroke-width="2"/>' +
    '<path d="M16 8c-6.8 0-9.6 3-9.6 5.6S9.4 19.4 16 19.4s9.6-3.2 9.6-5.8S22.8 8 16 8z" stroke-width="1.8"/>' +
    '<path d="M15.2 12.6c-6.6 0-9.9 3.1-9.9 6s3.6 5.9 10.3 5.9 9.7-3 9.7-5.9-3.5-6-10.1-6z" stroke-width="1.8" opacity=".9"/>' +
    '<path d="M16.6 17.8c-6.2 0-9.3 3-9.3 5.7s3.2 5.6 9.1 5.6 9.1-2.9 9.1-5.6-2.9-5.7-8.9-5.7z" stroke-width="1.8" opacity=".8"/>' +
    '<path d="M12.4 28.6c1.6 2.7 5.6 2.7 7.2 0" stroke-width="2.6"/>' +
    '<path d="M16 31v14" stroke-width="2"/></g>' +
    '<path d="M16 44.5' + BEAD_PATH + '" fill="url(#dark-coil-brass)"/></svg>';

  function U() { return BDAY.util; }
  function mq(q) { try { return window.matchMedia(q).matches; } catch (e) { return false; } }
  function modeNow() {
    return mq('(orientation: landscape) and (max-height: 500px)') ? 'land' : mq('(min-width: 760px)') ? 'wide' : 'phone';
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* ---- geometry: the cord hangs from the festoon wire (room.js draws it: a bulb every W/n px,
     y0 + a quadratic sag) halfway between two bulbs; the moon pool follows the layout ---- */
  function place(ctx) {
    var W = Math.max(1, window.innerWidth || 390), wide = W >= 760, mode = modeNow();
    var n = Math.max(3, Math.round(W / (wide ? 100 : 32))), y0 = wide ? 56 : 52, sag = wide ? Math.min(40, W * 0.022) : 15;
    var k = Math.min(n - 1, Math.max(1, Math.round(CORD_AT[mode] * n))), x = k * W / n, s = (x + 8) / (W + 16);
    ctx.ui.style.setProperty('--dark-cord-x', x.toFixed(1) + 'px');
    ctx.ui.style.setProperty('--dark-wire-y', (y0 + 4 * sag * s * (1 - s)).toFixed(1) + 'px');
    BDAY.room.place({ moon: MOON[mode] });
    S.modeChanged = !!S.mode && S.mode !== mode;
    S.mode = mode;
    measure(ctx);
    fit();
  }
  /* a long name makes the script block taller: when it would meet the flag (they share the phone's
     right half), it rises, but never into the festoon */
  function fit() {
    var box = R.open;
    if (!box || box.hidden || !R.cord || R.cord.hidden) return;
    box.style.top = '';
    var a = box.getBoundingClientRect(), f = R.cord.getBoundingClientRect();
    if (!a.height || !f.height || a.right <= f.left || a.left >= f.right) return;
    var over = a.bottom + 16 - f.top;
    if (over <= 0) return;
    var wide = (window.innerWidth || 390) >= 760, floor = (wide ? 56 + 40 : 52 + 15) + 44;
    box.style.top = Math.round(Math.max(floor, a.top - over) - (a.top - box.offsetTop)) + 'px';
  }
  /* the string's length (wire to bead), so the flag and bead swing around the wire with it */
  function measure(ctx) {
    var len = R.hang && !R.hang.hidden ? R.hang.offsetHeight : 0;
    if (len > 0) { S.len = len; ctx.ui.style.setProperty('--dark-cord-len', len + 'px'); }
  }

  /* ---- words ---- */
  function sameDay(a, b) { return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate(); }
  function isBirthday() { var b = BDAY.cfg.birthday; return !!b && sameDay(U().now(), b); }
  function firstHour() { return U().now().getHours() === 0; }
  function leadKey() {
    var today = isBirthday(), h0 = firstHour();
    if (today) return h0 ? 'dark.leadOfficial' : 'dark.leadToday';
    return !BDAY.cfg.birthday && h0 ? 'dark.leadOfficial' : 'dark.leadDefault';
  }
  function directionKey() { return firstHour() && (!BDAY.cfg.birthday || isBirthday()) ? 'dark.midnight' : 'dark.lightsUp'; }
  /* ui.text hides a missing line; a present one is shown again (the lead key can change per visit) */
  function put(el, key, vars) {
    var ok = BDAY.ui.text(el, key, vars);
    if (ok) el.hidden = false;
    return ok;
  }
  function fillSlug() {
    var now = U().now();
    if (!BDAY.ui.fill(R.slug, 'dark.slug', { time: U().fmtTime(now) }, { time: 'time' })) return;
    R.slug.hidden = false;
    var t = R.slug.querySelector('time');
    if (t) t.setAttribute('datetime', pad(now.getHours()) + ':' + pad(now.getMinutes()));
  }
  function fillOpen() { fillSlug(); put(R.lead, leadKey()); put(R.line, 'dark.line'); }
  function fillLock() {
    put(R.lslug, 'countdown.slug'); put(R.llead, 'countdown.lead'); put(R.lline, 'countdown.line'); put(R.lhint, 'countdown.hint');
    var lbl = BDAY.t('countdown.timerLabel');
    if (lbl === null) R.count.removeAttribute('aria-label'); else R.count.setAttribute('aria-label', lbl);
  }
  /* lines fade in one after another (opacity only, so reduced motion keeps it) */
  function lineUp(els, gap) {
    var i = 0;
    els.forEach(function (el) {
      if (el.hidden) return;
      U().animate(el, [{ opacity: 0 }, { opacity: 1 }], { ms: 300, delay: i * gap, fill: 'backwards', reduced: 'run' });
      i += 1;
    });
  }
  function speak(els) {
    var s = els.filter(function (el) { return !el.hidden && el.textContent; }).map(function (el) { return el.textContent; }).join(' ');
    if (s) BDAY.ui.say(s);
  }

  /* ---- the cord's motion: the flag and bead move together, the string stretches from the wire ---- */
  function stop(el) {
    if (!el || typeof el.getAnimations !== 'function') return;
    try { el.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) { /* ignore */ }
  }
  function stretch(y) { return 'scaleY(' + Math.max(0.02, (S.len + y) / S.len).toFixed(4) + ')'; }
  function hold(y) {
    R.pull.style.transform = y ? 'translateY(' + y.toFixed(1) + 'px)' : '';
    R.string.style.transform = y ? stretch(y) : '';
  }
  /* keyframes as [offset, y px, easing to the next one] */
  function play(points, ms) {
    var E = U().EASE;
    S.len = R.hang.offsetHeight || S.len || 1;
    stop(R.pull); stop(R.string); hold(0);
    var kf = function (fn) {
      return points.map(function (p) { return { offset: p[0], transform: fn(p[1]), easing: E[p[2]] || 'linear' }; });
    };
    U().animate(R.pull, kf(function (y) { return 'translateY(' + y + 'px)'; }), { ms: ms, easing: 'linear', fill: 'none' });
    return U().animate(R.string, kf(stretch), { ms: ms, easing: 'linear', fill: 'none' });
  }
  function autoPull() { return play([[0, 0, 'in'], [0.26, AUTO, 'out'], [0.6, -7, 'inout'], [0.82, 2, 'out'], [1, 0]], 640); }
  function bounce(y) { return play([[0, y, 'out'], [0.5, -Math.min(9, y * 0.16), 'inout'], [0.78, Math.min(3, y * 0.05), 'out'], [1, 0]], 480); }
  /* the knot slips: the bead falls from the coil to its place (700 ms, one bounce) */
  function drop(ctx) {
    R.coil.hidden = true;
    R.hang.hidden = false;
    R.cord.hidden = false;
    measure(ctx);
    if (ctx.reduced) { U().animate(R.hang, [{ opacity: 0 }, { opacity: 1 }], { ms: 300, reduced: 'run', fill: 'backwards' }); return; }
    var L = R.hang.offsetHeight || 1, from = Math.max(0, L - 56);
    play([[0, -from, 'in'], [0.62, 10, 'out'], [0.82, -3, 'inout'], [1, 0]], 700);
    /* the bead falls from the coil's place; the flag starts bunched up at the wire, over the chrome,
       so it shows only once it has fallen clear */
    U().animate(R.flag, [{ opacity: 0 }, { opacity: 0, offset: 0.24 }, { opacity: 1, offset: 0.5 }, { opacity: 1 }],
      { ms: 700, easing: 'linear', reduced: 'run', fill: 'none' });
  }
  function rubber(dy) { return dy >= 0 ? 88 * (1 - Math.exp(-dy / 88)) : -10 * (1 - Math.exp(dy / 40)); }

  /* ---- the countdown lock (only before midnight of birthdayDate, never with ?preview or after a replay) ---- */
  function stopCount() { if (S.stopCount) { S.stopCount(); S.stopCount = null; } }
  function cancelHint(fade) {
    var c = S.cancelHint;
    S.cancelHint = null;
    if (!c) return;
    if (fade && !R.hint.hidden) BDAY.ui.hide(R.hint, { fade: fade }).then(c); else c();
  }
  function locked(ctx) {
    ctx.phase('locked');
    BDAY.ui.chrome.mode('off');
    fillLock();
    R.open.hidden = true;
    R.lock.hidden = false;
    R.hang.hidden = true;
    R.cord.hidden = true;
    R.coil.hidden = false;
    var lines = [R.lslug, R.llead, R.lline, R.count, R.lhint];
    lineUp(lines, 300);
    U().animate(R.coil, [{ opacity: 0 }, { opacity: 1 }], { ms: 600, reduced: 'run', fill: 'backwards' });
    ctx.after(1200, function () { speak([R.llead, R.lline, R.lhint]); });
    S.stopCount = BDAY.countdown.run({
      onTick: function (txt) { R.count.textContent = txt; },
      onZero: function () { ctx.after(600, function () { unlock(ctx); }); }
    });
  }
  /* midnight: the count held 00:00:00 for 600 ms; the copy crossfades and the cord drops into reach */
  function unlock(ctx) {
    if (ctx.phase() !== 'locked') return;
    stopCount();
    fillOpen();
    R.open.hidden = false;
    R.cord.hidden = false;
    fit();
    U().animate(R.open, [{ opacity: 0 }, { opacity: 1 }], { ms: 300, reduced: 'run', fill: 'backwards' });
    BDAY.ui.hide(R.lock, { fade: 300 });
    U().animate(R.coil, [{ opacity: 1 }, { opacity: 0 }], { ms: 150, reduced: 'run', fill: 'forwards' });
    ctx.after(150, function () { drop(ctx); });
    ctx.after(400, function () { speak([R.slug, R.lead, R.line]); });
    ctx.phase('ready');
    BDAY.ui.chrome.mode('on');
    idle(ctx, 300);
  }

  /* ---- ready: the live slugline, the idle hint; nothing else runs (the perf probe measures now) ---- */
  function minuteClock(ctx) {
    if (S.minute) ctx.cancel(S.minute);
    var n = U().now(), ms = 60000 - (n.getSeconds() * 1000 + n.getMilliseconds()) + 40;
    S.minute = ctx.after(ms / BDAY.clock.scale, function () {
      S.minute = 0;
      if (S.pulled) return;
      fillSlug();
      minuteClock(ctx);
    });
  }
  function idle(ctx, after) {
    minuteClock(ctx);
    ctx.on(BDAY, 'visibility', function (d) {
      if (d && !d.hidden && !S.pulled && ctx.phase() === 'ready') { fillSlug(); minuteClock(ctx); }
    });
    if (BDAY.t('dark.cordHint') === null) return;
    ctx.after(after, function () {
      if (S.pulled) return;
      BDAY.ui.text(R.hint, 'dark.cordHint');
      R.hint.hidden = true;
      S.cancelHint = BDAY.ui.idleHint(R.cord, R.hint, 4000);
      ctx.after(4050, function () { if (!S.pulled && !R.hint.hidden) BDAY.ui.say(R.hint.textContent); });
    });
  }
  function ready(ctx) {
    fillOpen();
    R.open.hidden = false;
    R.lock.hidden = true;
    R.coil.hidden = true;
    R.hang.hidden = false;
    R.cord.hidden = false;
    measure(ctx);
    fit();
    lineUp([R.slug, R.lead, R.line], 400);
    U().animate(R.hang, [{ opacity: 0 }, { opacity: 1 }], { ms: 300, reduced: 'run', fill: 'backwards' });
    ctx.after(800, function () { speak([R.slug, R.lead, R.line]); });
    idle(ctx, 800);
    /* her own gesture brought her here (a replay, the rehearsal panel): the cord takes focus */
    if (ctx.entry.trigger) BDAY.ui.show(R.cord, { focus: true });
  }

  /* ---- the pull (t = 0): click, 12 ms, cue warm + the festoon at 0.15 s, the script out at 0.3 s,
     the direction at 1.8 s, "Put the record on" at 2.8 s ---- */
  function later(ctx, ms, fn) { S.seq.push(ctx.after(ms, fn)); }
  function pull(ctx) {
    if (S.pulled || ctx.phase() !== 'ready') return;
    S.pulled = true;
    spend();
    BDAY.sfx.play('click');
    U().vibrate(12);
    ctx.phase('lighting');
    if (S.dragY) bounce(S.dragY); else autoPull();
    S.dragY = 0;
    if (S.minute) { ctx.cancel(S.minute); S.minute = 0; }
    S.seq = [];
    later(ctx, 150, function () { BDAY.room.cue('warm'); BDAY.room.festoon.flickerOn(); });
    later(ctx, 300, function () {
      BDAY.ui.hide(R.open, { fade: 300 });
      cancelHint(300);
      R.hang.classList.add('is-spent');
    });
    later(ctx, 1800, function () { direction(); });
    later(ctx, 2800, function () { lit(ctx); });
  }
  /* the cord is done for good: aria-disabled, and out of the Tab order so Shift+Tab from the tape never
     stops on it (focus it may still hold stays until the tape takes it) */
  function spend() {
    R.cord.setAttribute('aria-disabled', 'true');
    R.cord.setAttribute('tabindex', '-1');
  }
  function direction() {
    if (R.dir.hidden && BDAY.ui.text(R.dir, directionKey(), null, { say: true })) { R.dir.hidden = true; BDAY.ui.show(R.dir); }
  }
  function lit(ctx) {
    S.seq.forEach(function (id) { ctx.cancel(id); });
    S.seq = [];
    ctx.phase('lit');
    BDAY.ui.show(R.tape, { focus: true });
  }
  /* rotation mid-sequence: jump to the end state at the new size (SPEC 2.0) */
  function finish(ctx) {
    BDAY.room.festoon.reset();   // the redrawn bulbs would restart the flicker part-way: they warm up with the cue instead
    BDAY.room.cue('warm');
    R.open.hidden = true;
    cancelHint(0);
    R.hang.classList.add('is-spent');
    direction();
    lit(ctx);
  }

  BDAY.scene('dark', {
    phases: ['ready', 'locked', 'lighting', 'lit'],
    entry: { action: 'replay', label: 'curtain.replay', via: 'dip' },
    mount: function (root, ctx) {
      var el = U().el;
      R.slug = el('p', { class: 'slugline' });
      R.lead = el('p', { class: 'line line--lead' });
      R.line = el('p', { class: 'line' });
      R.open = el('div', { class: 'dark-script' }, R.slug, R.lead, R.line);
      R.lslug = el('p', { class: 'slugline' });
      R.llead = el('p', { class: 'line line--lead' });
      R.lline = el('p', { class: 'line' });
      R.count = el('p', { class: 'big-count', role: 'timer' });
      R.lhint = el('p', { class: 'direction' });
      R.lock = el('div', { class: 'dark-script dark-script--lock', hidden: true }, R.lslug, R.llead, R.lline, R.count, R.lhint);
      /* the cord: one button (the tape flag + the brass bead); the string hangs from the wire above it */
      var word = BDAY.t('dark.cordLabel'), aria = BDAY.t('dark.cordAria');
      R.label = el('span', { class: 'dark-cord__label', text: word === null ? '→' : word });
      R.flag = el('span', { class: 'tape dark-cord__flag' }, R.label);
      R.bead = el('span', { class: 'dark-cord__bead' });
      R.bead.innerHTML = BEAD;
      R.pull = el('span', { class: 'dark-cord__pull' }, R.flag, R.bead);
      R.cord = el('button', { type: 'button', class: 'cord', 'data-action': 'pull-cord',
        'aria-label': aria !== null ? aria : word === null ? 'ui.dark.cordLabel' : null }, R.pull);
      R.string = el('span', { class: 'dark-cord__string', 'aria-hidden': 'true' });
      R.hang = el('div', { class: 'dark-cord' }, R.string, R.cord);
      R.coil = el('span', { class: 'dark-coil', 'aria-hidden': 'true', hidden: true });
      R.coil.innerHTML = COIL;
      [R.open, R.lock, R.coil, R.hang].forEach(function (n) { ctx.ui.insertBefore(n, ctx.dock); });
      R.hint = el('p', { class: 'direction dark-hint', hidden: true });
      R.dir = el('p', { class: 'direction', hidden: true });
      R.tape = BDAY.ui.tape('dark.playRecord', 'play-record');
      [R.hint, R.dir, R.tape].forEach(function (n) { ctx.dock.appendChild(n); });

      ctx.action('pull-cord', function () { pull(ctx); });
      ctx.action('play-record', function () { BDAY.audio.unlock({ force: true }); ctx.next(); });
      /* the drag: rubber-band resistance; at 46 px or more the release fires, less springs back */
      BDAY.ui.drag(R.cord, {
        onMove: function (dx, dy) {
          if (S.pulled || ctx.phase() !== 'ready') return;
          if (!S.held) {
            S.held = true;
            stop(R.pull); stop(R.string);
            S.len = R.hang.offsetHeight || 1;
            R.hang.classList.add('is-held');
          }
          hold(rubber(dy));
        },
        onEnd: function (dx, dy) {
          if (!S.held) return;
          S.held = false;
          R.hang.classList.remove('is-held');
          var y = rubber(dy);
          if (dy >= FIRE && !S.pulled && ctx.phase() === 'ready') {
            S.dragY = y;
            BDAY.audio.unlock();
            /* ui.drag swallows the first click after a drag, which can be this one: then try once more */
            BDAY.ui.trigger('pull-cord');
            if (!S.pulled) BDAY.ui.trigger('pull-cord');
            if (S.pulled) return;
            S.dragY = 0;
          }
          bounce(y);
        }
      });
      ctx.listen(BDAY, 'resize', function () { place(ctx); });
      ctx.listen(BDAY, 'fonts:late', fit);
      BDAY.fonts.ready.then(fit);
      place(ctx);
    },
    enter: function (ctx) {
      place(ctx);
      if (BDAY.countdown.locked()) locked(ctx); else ready(ctx);
    },
    resize: function (ctx) {
      if (S.modeChanged && ctx.phase() === 'lighting') finish(ctx);
      S.modeChanged = false;
    },
    exit: function () {
      stopCount();
      cancelHint(0);
      S.held = false;
    },
    reset: function () {
      stopCount();
      cancelHint(0);
      S.pulled = false; S.held = false; S.dragY = 0; S.minute = 0; S.seq = [];
      stop(R.pull); stop(R.string); stop(R.hang); stop(R.open); stop(R.lock); stop(R.coil); hold(0);
      R.cord.removeAttribute('aria-disabled');
      R.cord.removeAttribute('tabindex');
      R.cord.hidden = false;
      R.hang.hidden = false;
      R.hang.classList.remove('is-held', 'is-spent');
      R.coil.hidden = true;
      R.open.hidden = false;
      R.lock.hidden = true;
      [R.hint, R.dir, R.tape].forEach(function (n) { n.hidden = true; });
    },
    /* deep links: the room as the pull leaves it (lights on, the script gone, the cord spent) */
    prepare: function () {
      BDAY.room.cue('warm', { ms: 0 });
      S.pulled = true;
      spend();
      R.open.hidden = true;
      R.hang.classList.add('is-spent');
    }
  });
})(window.BDAY = window.BDAY || {});
