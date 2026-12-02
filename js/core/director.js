/* js/core/director.js · BDAY.scene, BDAY.director, BDAY.state, BDAY.show (SPEC 6.5.11, 6.6, 6.7)
   Scenes, transitions (dip / cut / recede), the slate, error isolation and the failsafe tape. */
(function (BDAY) {
  'use strict';
  var SCENES = ['dark', 'record', 'projector', 'cake', 'peak', 'card', 'curtain'];
  var ENTRY = {
    dark: { action: 'replay', label: 'curtain.replay', via: 'dip' },
    record: { action: 'play-record', label: 'dark.playRecord', via: 'dip' },
    projector: { action: 'projector-on', label: 'record.projectorOn', via: 'dip' },
    cake: { action: 'bring-cake', label: 'projector.bringCake', via: 'dip' },
    peak: { action: 'blow', label: 'cake.hold', via: 'cut' },
    card: { action: 'open-card', label: 'peak.openCard', via: 'recede' },
    curtain: { action: 'lights-off', label: 'card.lightsOff', via: 'cut' }
  };
  var PHASES = { dark: ['ready', 'locked', 'lighting', 'lit'], record: ['spinning', 'ready'], projector: ['slide-0'],
    cake: ['unlit', 'match', 'lit', 'wish', 'listening', 'blowing', 'out'],
    peak: ['blackout', 'sing', 'writing', 'lit', 'settled', 'encore'], card: ['card-1'], curtain: ['fading', 'ghost'] };
  var KEYS = { projector: { next: 'next-photo', prev: 'prev-photo' }, card: { next: 'next-card', prev: 'prev-card', space: 'next-card' } };
  var defs = {}, placeholders = {}, ctxs = {}, shots = {}, cur = null, curPhase = null, running = null, isBusy = false;
  var started = false, crashId = null, stageEl = null, uiLayerEl = null;

  BDAY.SCENES = SCENES.slice();
  BDAY.show = { wishTime: null };

  function fault(id, err) { BDAY.util.fault('scene:' + id, err); }
  function q(sel) { return document.querySelector(sel); }
  function def(id) {
    return defs[id] || placeholders[id] || (placeholders[id] = { placeholder: true, phases: PHASES[id], entry: ENTRY[id], keys: KEYS[id] });
  }
  function phasesOf(id) { var p = def(id).phases; return Array.isArray(p) && p.length ? p : PHASES[id]; }
  function entryOf(id) {
    var e = def(id).entry || {}, b = ENTRY[id];
    return { action: e.action || b.action, label: e.label || b.label, via: e.via || b.via };
  }
  function available(id) {
    var d = def(id), dflt = id === 'projector' ? BDAY.photos.count() > 0 : id === 'card' ? !!(BDAY.cfg.cards && BDAY.cfg.cards.length) : true;
    if (typeof d.available !== 'function') return dflt;
    try { return !!d.available(BDAY.cfg); } catch (err) { fault(id, err); return dflt; }
  }
  function order() { return SCENES.filter(available); }
  function nextAvailable(id) {
    for (var i = Math.max(0, SCENES.indexOf(id)); i < SCENES.length; i++) if (available(SCENES[i])) return SCENES[i];
    return 'curtain';
  }
  function forward(id) {
    id = id || cur;
    var i = SCENES.indexOf(id);
    if (i < 0) return null;
    for (var j = i + 1; j < SCENES.length; j++) {
      if (!available(SCENES[j])) continue;
      var e = entryOf(SCENES[j]);
      return { action: e.action, label: e.label, to: SCENES[j], via: e.via };
    }
    var d = entryOf('dark'); // after the curtain: from the top
    return { action: d.action, label: d.label, to: 'dark', via: d.via };
  }
  function setPhase(name) {
    curPhase = name;
    document.body.setAttribute('data-phase', name);
    BDAY.state.phase = name;
    BDAY.emit('phase', { scene: cur, phase: name });
  }
  function setBusy(on) {
    isBusy = !!on;
    BDAY.state.busy = isBusy;
    BDAY.ui.block(stageEl, 'transition', isBusy);
    BDAY.ui.block(uiLayerEl, 'transition', isBusy);
  }
  function listenTo(target, type, fn, opts) {
    if (target === BDAY) return BDAY.on(type, fn);
    if (!target || typeof target.addEventListener !== 'function') return function () {};
    target.addEventListener(type, fn, opts);
    return function () { target.removeEventListener(type, fn, opts); };
  }

  /* ---- ctx: one per scene, made at mount, kept for the page's life ---- */
  function makeCtx(id) {
    var c = { id: id, root: q('[data-root="' + id + '"]'), ui: q('[data-ui="' + id + '"]') };
    var visit = 0, timers = [], frames = [], offs = [], waits = [], actions = {};
    c.dock = c.ui ? c.ui.querySelector('.dock') : null;
    c.cfg = BDAY.cfg;
    c.t = BDAY.t;
    c.entry = { from: null, trigger: null, phase: null, deepLink: false, t0: 0 };
    var wrap = function (fn) {
      var v = visit;
      return function () {
        if (v !== visit) return undefined;
        try { return fn.apply(null, arguments); } catch (err) { fault(id, err); return undefined; }
      };
    };
    var page = function (fn) {
      return function () { try { return fn.apply(null, arguments); } catch (err) { fault(id, err); return undefined; } };
    };
    c.shot = function (name) { return shots[name] || null; };
    c.isCurrent = function () { return cur === id; };
    c.phase = function (name) {
      if (name === undefined || name === null) return cur === id ? curPhase : null;
      if (cur !== id) { console.warn('[scene:' + id + '] phase ignored while not current:', name); return null; }
      setPhase(String(name));
      return curPhase;
    };
    /* visit-scoped work is only scheduled while the scene is current */
    c.at = function (ms, fn) {
      if (cur !== id) return 0;
      var tid = BDAY.clock.after(Math.max(0, c.entry.t0 + (+ms || 0) - BDAY.clock.now()), wrap(fn));
      timers.push(tid);
      return tid;
    };
    c.after = function (ms, fn) { if (cur !== id) return 0; var tid = BDAY.clock.after(ms, wrap(fn)); timers.push(tid); return tid; };
    c.every = function (ms, fn) { if (cur !== id) return 0; var tid = BDAY.clock.every(ms, wrap(fn)); timers.push(tid); return tid; };
    c.cancel = function (tid) { BDAY.clock.cancel(tid); var i = timers.indexOf(tid); if (i >= 0) timers.splice(i, 1); };
    c.wait = function (ms) {
      var v = visit;
      if (cur !== id) return Promise.resolve(false);
      return new Promise(function (resolve) {
        waits.push(resolve);
        timers.push(BDAY.clock.after(ms, function () {
          var i = waits.indexOf(resolve);
          if (i >= 0) waits.splice(i, 1);
          resolve(v === visit && cur === id);
        }));
      });
    };
    c.frame = function (fn) {
      var v = visit;
      if (cur !== id) return function () {};
      var off = BDAY.clock.frame(function (dt, n) {
        if (v !== visit) return false;
        try { return fn(dt, n); } catch (err) { fault(id, err); return false; }
      });
      frames.push(off);
      return off;
    };
    c.on = function (target, type, fn, opts) {
      if (cur !== id) return function () {};
      var off = listenTo(target, type, wrap(fn), opts);
      offs.push(off);
      return off;
    };
    c.listen = function (target, type, fn, opts) { return listenTo(target, type, page(fn), opts); };
    c.action = function (action, fn) {
      if (action && typeof fn === 'function') (actions[action] = actions[action] || []).push(fn);
    };
    c.goTo = function (to, opts) { return cur === id ? goTo(to, opts) : Promise.resolve(false); };
    c.next = function (opts) { return cur === id ? next(opts) : Promise.resolve(false); };
    c.forward = function () { return forward(id); };
    Object.defineProperty(c, 'reduced', { enumerable: true, get: function () { return !!BDAY.env.reducedMotion; } });
    Object.defineProperty(c, 'fast', { enumerable: true, get: function () { return BDAY.clock.scale !== 1; } });
    /* director-internal */
    c._actions = actions;
    c._begin = function () { visit++; };
    c._end = function () {
      visit++;
      timers.forEach(function (tid) { BDAY.clock.cancel(tid); });
      frames.forEach(function (off) { off(); });
      offs.forEach(function (off) { try { off(); } catch (e) { /* ignore */ } });
      var w = waits.slice();
      timers.length = frames.length = offs.length = waits.length = 0;
      w.forEach(function (r) { r(false); });
    };
    return c;
  }

  /* ---- transitions ---- */
  function shotState(name, st, o) {
    var el = shots[name];
    if (!el) return;
    var ms = o && o.ms != null && isFinite(o.ms) ? +o.ms : null;
    el.style.transitionDuration = ms === null ? '' : Math.round(ms * BDAY.clock.scale) + 'ms';
    if (st === 'hidden') {
      el.setAttribute('hidden', '');
      el.classList.remove('is-pushed', 'is-receded', 'is-gone');
      return;
    }
    el.removeAttribute('hidden');
    ['pushed', 'receded', 'gone'].forEach(function (s) { el.classList.toggle('is-' + s, s === st); });
  }
  function leave(from, to, via) {
    var c = ctxs[from], d = def(from), p = null;
    BDAY.emit('scene:exit', { id: from, to: to, via: via });
    c._end();
    if (c.dock) Array.prototype.slice.call(c.dock.querySelectorAll('[data-failsafe]')).forEach(function (n) { n.parentNode.removeChild(n); });
    try { if (typeof d.exit === 'function') p = d.exit(c, to); } catch (err) { fault(from, err); }
    if (!p || typeof p.then !== 'function') return Promise.resolve();
    return Promise.race([p.then(null, function (err) { fault(from, err); }), BDAY.clock.wait(1500)]);
  }
  function failsafe(c) {
    c.after(600, function () {
      if (cur !== c.id || !c.dock || c.dock.querySelector('.tape:not(.tape--gaffer):not([hidden])')) return;
      var f = forward(c.id);
      if (!f) return;
      var b = BDAY.ui.tape(f.label, f.action);
      b.setAttribute('data-failsafe', '');
      c.dock.appendChild(b);
      BDAY.ui.show(b, { focus: true });
    });
  }
  function swap(from, to, o, via, exitP, t0) {
    var fc = from ? ctxs[from] : null, tc = ctxs[to], nd = def(to);
    if (fc && from !== to) {
      var olds = [fc.root, fc.ui].filter(Boolean);
      if (via === 'cut') {
        olds.forEach(function (n) { n.setAttribute('inert', ''); });
        exitP.then(function () {
          if (cur === from) return;
          olds.forEach(function (n) { n.setAttribute('hidden', ''); n.removeAttribute('inert'); });
        });
      } else olds.forEach(function (n) { n.setAttribute('hidden', ''); });
    }
    Object.keys(shots).forEach(function (name) {
      var el = shots[name];
      if (nd.shot === name) {
        if (via === 'dip' || !fc || def(from).shot !== name) shotState(name, 'normal');
        el.removeAttribute('inert');
      } else {
        if (via === 'recede' && fc && def(from).shot === name) shotState(name, 'receded');
        else if (via === 'dip') shotState(name, 'hidden');
        el.setAttribute('inert', '');
      }
    });
    [tc.root, tc.ui].forEach(function (n) { if (n) { n.removeAttribute('hidden'); n.removeAttribute('inert'); } });
    cur = to;
    document.body.setAttribute('data-scene', to);
    BDAY.state.scene = to;
    setPhase(o.phase || phasesOf(to)[0]);
    BDAY.ui.chrome.mode('on');
    var ord = order(), n = ord.indexOf(to) + 1;
    BDAY.ui.chrome.slate(n, ord.length);
    BDAY.state.slate = { n: n, total: ord.length };
    tc.entry = { from: from, trigger: o.trigger || BDAY.state.lastAction || null, phase: curPhase, deepLink: !!o.deepLink, t0: t0 };
    tc._begin();
    BDAY.emit('scene:enter', { id: to, from: from, trigger: tc.entry.trigger, phase: curPhase });
    var failed = !!tc._mountFailed || !!nd.placeholder;
    try {
      if (crashId === to) throw new Error('?crash=' + to + ': a deliberate fault to test the failsafe');
      if (typeof nd.enter === 'function') {
        var r = nd.enter(tc);
        if (r && typeof r.then === 'function') r.then(null, function (err) { fault(to, err); });
      }
    } catch (err) { fault(to, err); failed = true; }
    if (failed) failsafe(tc);
  }
  /* runs one transition; `running` is set before it starts, so a nested goTo gets the same Promise */
  function settle(fn) {
    var done;
    running = new Promise(function (r) { done = r; });
    var mine = running;
    var p;
    try { p = Promise.resolve(fn()); } catch (err) { p = Promise.reject(err); }
    p.then(function () {
      if (running === mine) running = null;
      done();
    }, function (err) {
      BDAY.util.fault('core:director', err);
      setBusy(false);
      if (running === mine) running = null;
      done();
    });
    return mine;
  }
  function goTo(id, o) {
    if (running) return running;
    o = o || {};
    if (SCENES.indexOf(id) < 0) id = 'dark';
    if (!available(id)) id = nextAvailable(id);
    var from = cur, via = o.via || entryOf(id).via, t0 = BDAY.clock.now();
    return settle(async function () {
      setBusy(true);
      var exitP = from ? leave(from, id, via) : Promise.resolve();
      if (via === 'dip') {
        await BDAY.room.dim(true);
        swap(from, id, o, via, exitP, t0);
        await BDAY.room.dim(false);
      } else swap(from, id, o, via, exitP, t0);
      setBusy(false);
      BDAY.ui.afterTransition();
    });
  }
  function next(o) {
    o = o || {};
    var f = forward(cur);
    if (!f) return Promise.resolve(false);
    if (f.to === 'dark') return replay();
    return goTo(f.to, { via: o.via || f.via, phase: o.phase, trigger: o.trigger, deepLink: o.deepLink });
  }
  function resetAll(ids, kind) {
    ids.forEach(function (id) {
      var d = def(id);
      if (typeof d.reset !== 'function') return;
      try { d.reset(ctxs[id], kind); } catch (err) { fault(id, err); }
    });
  }
  /* replay: everything back to never-visited, then the dark room (never locks again) */
  function replay() {
    if (running) return running;
    var from = cur, t0 = BDAY.clock.now();
    return settle(async function () {
      setBusy(true);
      var exitP = from ? leave(from, 'dark', 'dip') : Promise.resolve();
      await BDAY.room.dim(true);
      BDAY.countdown.release();
      resetAll(SCENES.slice().reverse(), 'replay');
      BDAY.audio.reset();
      BDAY.fx.clear();
      BDAY.room.cue('dark', { ms: 0 });
      BDAY.room.festoon.reset();
      Object.keys(shots).forEach(function (n) { shotState(n, 'hidden'); });
      BDAY.show.wishTime = null;
      BDAY.state.wishTime = null;
      BDAY.emit('reset', { kind: 'replay' });
      swap(from, 'dark', { trigger: 'replay' }, 'dip', exitP, t0);
      await BDAY.room.dim(false);
      setBusy(false);
      BDAY.ui.afterTransition();
    });
  }
  /* relight: back to the cake at its wish, every candle lit */
  function relight() {
    if (running) return running;
    var from = cur, t0 = BDAY.clock.now();
    return settle(async function () {
      setBusy(true);
      var exitP = from ? leave(from, 'cake', 'dip') : Promise.resolve();
      await BDAY.room.dim(true);
      resetAll(['peak', 'card', 'curtain'], 'relight');
      BDAY.fx.clear();
      BDAY.audio.hush(0);
      BDAY.emit('reset', { kind: 'relight' });
      swap(from, 'cake', { trigger: 'relight', phase: 'wish' }, 'dip', exitP, t0);
      await BDAY.room.dim(false);
      setBusy(false);
      BDAY.ui.afterTransition();
    });
  }
  /* ?scene=peak: blow out the candles as soon as the hold tape is live */
  function autopilot() {
    var t = 0;
    BDAY.clock.frame(function (dt) {
      t += dt;
      if (cur !== 'cake' || t > 20000) return false;
      return isBusy || !BDAY.ui.trigger('blow');
    });
  }
  function start() {
    if (started) return running || Promise.resolve();
    started = true;
    var target = BDAY.params.scene;
    if (!target) return goTo('dark', { via: 'cut' });
    if (SCENES.indexOf(target) < 0) target = 'dark';
    var pilot = target === 'peak', id = nextAvailable(pilot ? 'cake' : target);
    SCENES.slice(0, SCENES.indexOf(id)).forEach(function (s) {
      var d = def(s);
      if (!available(s) || typeof d.prepare !== 'function') return;
      try { d.prepare(ctxs[s]); } catch (err) { fault(s, err); }
    });
    var p = goTo(id, { via: 'cut', deepLink: true, phase: pilot && id === 'cake' ? 'wish' : undefined, trigger: 'roll' });
    if (pilot && id === 'cake') autopilot();
    return p;
  }
  function onResize() {
    BDAY.emit('resize', { w: window.innerWidth, h: window.innerHeight });
    if (!cur) return;
    var d = def(cur);
    if (typeof d.resize === 'function') { try { d.resize(ctxs[cur]); } catch (err) { fault(cur, err); } }
  }

  BDAY.scene = function (id, d) {
    if (SCENES.indexOf(id) < 0) { BDAY.util.fault('director', 'unknown scene ' + id); return; }
    if (defs[id]) { BDAY.util.fault('director', new Error('scene registered twice: ' + id)); return; }
    defs[id] = d && typeof d === 'object' ? d : {};
  };
  BDAY.director = {
    init: function () {
      var p = BDAY.params || {};
      stageEl = q('.stage');
      uiLayerEl = q('.ui-layer');
      Array.prototype.forEach.call(document.querySelectorAll('[data-shot]'), function (el) { shots[el.getAttribute('data-shot')] = el; });
      crashId = (p.preview || p.scene) && p.crash ? p.crash : null;
      BDAY.state.scene = null; BDAY.state.phase = null; BDAY.state.busy = false; BDAY.state.wishTime = null;
      BDAY.state.slate = { n: 0, total: 0 };
      SCENES.forEach(function (id) {
        var c = ctxs[id] = makeCtx(id), d = defs[id];
        if (c.ui && !c.ui.hasAttribute('tabindex')) c.ui.setAttribute('tabindex', '-1');
        if (!d || typeof d.mount !== 'function') return;
        try { d.mount(c.root, c); } catch (err) { c._mountFailed = true; fault(id, err); }
      });
      var deb = BDAY.util.debounce(onResize, 150);
      window.addEventListener('resize', deb);
      window.addEventListener('orientationchange', deb);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', deb);
    },
    start: start,
    current: function () { return cur; },
    phase: function (name) { if (name != null && cur) setPhase(String(name)); return curPhase; },
    order: order, forward: forward, goTo: goTo, next: next,
    root: function (id) { return ctxs[id] ? ctxs[id].root : null; },
    ui: function (id) { return ctxs[id] ? ctxs[id].ui : null; },
    dock: function (id) { return ctxs[id] ? ctxs[id].dock : null; },
    shot: function (name) { return shots[name] || null; },
    shotState: shotState, replay: replay, relight: relight,
    setWish: function (date) {
      var d = date instanceof Date && !isNaN(date.getTime()) ? date : BDAY.util.now();
      BDAY.show.wishTime = d;
      BDAY.state.wishTime = d.toISOString();
      BDAY.emit('wish', { time: d });
    },
    busy: function () { return isBusy; },
    /* core-internal (ui.js): the router's scene dispatch, the keyboard map, trigger's search scope */
    dispatch: function (action, el, e) {
      if (!cur) return;
      var c = ctxs[cur], fns = c._actions[action];
      if (fns) fns.slice().forEach(function (fn) { try { fn(el, e); } catch (err) { fault(cur, err); } });
      if (el && el.hasAttribute && el.hasAttribute('data-failsafe')) next({ trigger: action });
    },
    keys: function () { return cur ? def(cur).keys || null : null; },
    scope: function () {
      if (!cur) return [];
      var c = ctxs[cur], d = def(cur), out = [c.ui, c.root];
      if (d.shot && shots[d.shot]) out.push(shots[d.shot]);
      return out.filter(Boolean);
    }
  };
})(window.BDAY = window.BDAY || {});
