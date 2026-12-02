/* js/core/util.js · BDAY.util, BDAY.env, BDAY.params, BDAY.on/off/emit, BDAY.fonts (SPEC 6.5.1)
   Loading this file only defines things; boot.js starts them. */
(function (BDAY) {
  'use strict';
  BDAY.version = '3.0.0';
  BDAY.state = BDAY.state || {};
  if (!BDAY.state.errors) BDAY.state.errors = [];

  var noop = function () {};
  var EASE = { out: 'cubic-bezier(.22,.8,.24,1)', 'in': 'cubic-bezier(.5,0,.75,0)',
    inout: 'cubic-bezier(.65,0,.35,1)', spring: 'cubic-bezier(.2,.9,.2,1.15)' };

  /* ---- the one error reporter ---- */
  function fault(scope, err) {
    try {
      console.error('[' + scope + ']', err);
      var msg = err && err.message ? err.message : String(err);
      var list = BDAY.state.errors;
      list.push(scope + ': ' + msg);
      if (list.length > 50) list.splice(0, list.length - 50);
    } catch (e) { /* the reporter never throws */ }
  }

  /* ---- events: synchronous, every listener isolated ---- */
  var listeners = {};
  function off(type, fn) {
    var l = listeners[type];
    if (!l) return;
    var i = l.indexOf(fn);
    if (i >= 0) l.splice(i, 1);
  }
  function on(type, fn) {
    if (typeof fn !== 'function') return noop;
    (listeners[type] = listeners[type] || []).push(fn);
    return function () { off(type, fn); };
  }
  function emit(type, detail) {
    var l = listeners[type];
    if (!l || !l.length) return;
    l.slice().forEach(function (fn) {
      try { fn(detail); } catch (err) { fault('event:' + type, err); }
    });
  }

  /* ---- DOM builders (never parse HTML) ---- */
  function append(node, kids) {
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c == null || c === false) continue;
      if (Array.isArray(c)) append(node, c);
      else node.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
    }
  }
  function apply(node, attrs, kids) {
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') { if (v != null) node.textContent = String(v); }
      else if (k === 'style') {
        if (typeof v === 'string') node.setAttribute('style', v);
        else if (v) Object.keys(v).forEach(function (p) {
          if (p.charAt(0) === '-') node.style.setProperty(p, v[p]); else node.style[p] = v[p];
        });
      }
      else if (k === 'hidden') { if (v) node.setAttribute('hidden', ''); }
      else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v != null) node.setAttribute(k, String(v));
    });
    append(node, kids);
    return node;
  }
  function el(tag, attrs) {
    return apply(document.createElement(tag), attrs, Array.prototype.slice.call(arguments, 2));
  }
  function svg(tag, attrs) {
    return apply(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, Array.prototype.slice.call(arguments, 2));
  }

  /* ---- WAAPI wrapper: design ms, paused with the tab, never rejects ---- */
  var anims = [], animPaused = false;
  function animate(node, keyframes, o) {
    o = o || {};
    return new Promise(function (resolve) {
      if (!node || !keyframes || !keyframes.length) { resolve(); return; }
      var last = keyframes[keyframes.length - 1];
      var jump = function () {
        try {
          Object.keys(last).forEach(function (p) {
            if (p !== 'offset' && p !== 'easing' && p !== 'composite') node.style[p] = last[p];
          });
        } catch (e) { /* ignore */ }
        resolve();
      };
      if ((BDAY.env.reducedMotion && (o.reduced || 'end') === 'end') || typeof node.animate !== 'function') { jump(); return; }
      var sc = BDAY.clock ? BDAY.clock.scale : 1, a;
      try {
        a = node.animate(keyframes, { duration: Math.max(0, (o.ms == null ? 300 : o.ms) * sc),
          delay: Math.max(0, (o.delay || 0) * sc), easing: o.easing || EASE.out, fill: o.fill || 'both' });
      } catch (e) { jump(); return; }
      anims.push(a);
      if (animPaused) { try { a.pause(); } catch (e) { /* ignore */ } }
      var done = function () {
        var i = anims.indexOf(a);
        if (i >= 0) anims.splice(i, 1);
        resolve();
      };
      a.onfinish = done;
      a.oncancel = done;
    });
  }
  /* core-internal: clock.js pauses / resumes every running animate() with the tab */
  animate.pauseAll = function (paused) {
    animPaused = !!paused;
    anims.forEach(function (a) { try { if (paused) a.pause(); else a.play(); } catch (e) { /* ignore */ } });
  };

  function token(name) {
    try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); } catch (e) { return ''; }
  }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function rng(seed) {
    var a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM[:SS]" as LOCAL time; null when not a real date */
  function parseDate(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
    if (+(m[4] || 0) > 23 || +(m[5] || 0) > 59 || +(m[6] || 0) > 59) return null;
    return d;
  }

  var nowOffset = 0;
  function now() { return new Date(Date.now() + nowOffset); }

  var fmtCache = {};
  function fmt(kind, date) {
    var c = BDAY.cfg || {}, loc = c.locale || 'en-US', h12 = c.clock !== '24h';
    var key = kind + '|' + loc + '|' + h12, f = fmtCache[key];
    if (!f) {
      var opts = kind === 'time' ? { hour: 'numeric', minute: '2-digit', hour12: h12 }
        : { day: 'numeric', month: 'long', year: 'numeric' };
      try { f = new Intl.DateTimeFormat(loc, opts); } catch (e) { f = new Intl.DateTimeFormat('en-US', opts); }
      fmtCache[key] = f;
    }
    try {
      var s = f.format(date instanceof Date ? date : now());
      /* a time never breaks between its digits and AM/PM ("11:57 / AM"): no-break spaces inside it */
      return kind === 'time' ? s.replace(/[\s ]+/g, ' ') : s;
    } catch (e) { return ''; }
  }

  function vibrate(pattern) {
    try {
      if (!navigator.vibrate || BDAY.env.reducedMotion) return;
      var ua = navigator.userActivation;
      if (ua ? ua.hasBeenActive : (BDAY.audio && BDAY.audio.unlocked)) navigator.vibrate(pattern);
    } catch (e) { /* never throws, never logs */ }
  }
  function debounce(fn, ms) {
    var id = 0;
    return function () {
      var self = this, args = arguments;
      if (id) BDAY.clock.cancel(id);
      id = BDAY.clock.after(ms, function () { id = 0; fn.apply(self, args); });
    };
  }
  function once(fn) {
    var done = false, v;
    return function () { if (!done) { done = true; v = fn.apply(this, arguments); } return v; };
  }
  function graphemes(s) {
    s = String(s == null ? '' : s);
    try {
      if (window.Intl && Intl.Segmenter) {
        var out = [], it = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s);
        Array.from(it).forEach(function (g) { out.push(g.segment); });
        return out;
      }
    } catch (e) { /* fall back */ }
    return Array.from(s);
  }

  BDAY.util = {
    el: el, svg: svg, animate: animate, EASE: EASE, token: token, clamp: clamp, lerp: lerp, rng: rng,
    now: now, parseDate: parseDate, graphemes: graphemes,
    fmtTime: function (d) { return fmt('time', d); },
    fmtDate: function (d) { return fmt('date', d); },
    vibrate: vibrate, debounce: debounce, once: once, fault: fault,
    sleep: function (ms) { return BDAY.clock.wait(ms); },
    initEnv: initEnv
  };
  BDAY.on = on;
  BDAY.off = off;
  BDAY.emit = emit;

  /* ---- environment: filled once by boot (initEnv); reducedMotion stays live ---- */
  BDAY.env = { reducedMotion: false, touch: false, ios: false, inApp: false, file: false,
    secure: false, canDownload: false, volumeLocked: false };
  function initEnv() {
    var env = BDAY.env, ua = navigator.userAgent || '', root = document.documentElement, mq = null;
    try { env.touch = matchMedia('(pointer: coarse)').matches; } catch (e) { /* ignore */ }
    env.ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    env.inApp = /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|BytedanceWebview|musical_ly|TikTok|Snapchat|; wv\)/i.test(ua);
    env.file = location.protocol === 'file:';
    env.secure = window.isSecureContext === true;
    env.canDownload = !env.ios && !env.inApp && typeof HTMLAnchorElement !== 'undefined' &&
      'download' in HTMLAnchorElement.prototype;
    try { mq = matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) { /* ignore */ }
    var sync = function (fire) {
      var on = !!(mq && mq.matches);
      var changed = on !== env.reducedMotion;
      env.reducedMotion = on;
      if (on) root.setAttribute('data-reduced-motion', ''); else root.removeAttribute('data-reduced-motion');
      BDAY.state.reduced = on;
      if (fire && changed) emit('reduced', { on: on });
    };
    sync(false);
    if (mq) {
      var h = function () { sync(true); };
      if (mq.addEventListener) mq.addEventListener('change', h); else if (mq.addListener) mq.addListener(h);
    }
  }

  /* ---- URL parameters (SPEC 6.7), parsed once ---- */
  var KNOWN = ['preview', 'scene', 'fast', 'debug', 'name', 'lights', 'from', 'reply', 'date', 'now',
    'age', 'candles', 'photos', 'shapes', 'lines', 'audio', 'tier', 'crash'];
  function dec(s) { try { return decodeURIComponent(String(s).replace(/\+/g, ' ')); } catch (e) { return String(s); } }
  function parseParams() {
    var p = { preview: false, scene: null, fast: false, debug: false, name: null, lights: null, from: null,
      reply: null, date: null, now: null, age: null, candles: null, photos: null, shapes: false, lines: null,
      audio: null, tier: null, crash: null, qa: false };
    var q = '';
    try { q = String(location.search || '').replace(/^\?/, ''); } catch (e) { /* ignore */ }
    q.split('&').forEach(function (pair) {
      if (!pair) return;
      var i = pair.indexOf('='), k = dec(i < 0 ? pair : pair.slice(0, i)), v = i < 0 ? '' : dec(pair.slice(i + 1));
      if (KNOWN.indexOf(k) < 0) return;
      if (k === 'preview' || k === 'fast' || k === 'debug' || k === 'shapes') p[k] = v !== '0' && v !== 'false';
      else if (k === 'age' || k === 'candles' || k === 'photos' || k === 'lines') {
        var n = parseInt(v, 10);
        p[k] = isFinite(n) ? n : null;
      } else p[k] = v;
      if (k !== 'preview' && k !== 'scene') p.qa = true;
    });
    if (p.scene) p.preview = true;
    if (p.tier !== 'low' && p.tier !== 'high') p.tier = null;
    if (p.now) {
      var d = parseDate(p.now);
      if (d) nowOffset = d.getTime() - Date.now();
    }
    return p;
  }
  BDAY.params = parseParams();

  /* ---- fonts ----
     The Google Fonts sheet never blocks the first paint (index.html loads it as media="print" and
     flips it to "all" on load or error, 8.3). A face can only be asked for once its @font-face
     rules exist, so every load below waits for the sheet first, inside its own timeout. */
  var sheet = new Promise(function (resolve) {
    var l = document.querySelector('link[data-fonts]');
    if (!l || l.media !== 'print') { resolve(); return; }
    l.addEventListener('load', function () { resolve(); });
    l.addEventListener('error', function () { resolve(); });
  });
  function faces(spec, text) {
    return sheet.then(function () { return document.fonts.load(spec, text ? String(text) : undefined); });
  }
  BDAY.fonts = {
    ready: Promise.resolve(),
    load: function (spec, text, timeoutMs) {
      return new Promise(function (resolve) {
        var fs = document.fonts, done = false, tm = 0;
        var finish = function (ok) { if (done) return; done = true; clearTimeout(tm); resolve(ok); };
        if (!fs || typeof fs.load !== 'function') { finish(false); return; }
        tm = setTimeout(function () { finish(false); }, timeoutMs == null ? 3000 : timeoutMs);
        faces(spec, text).then(function (f) { finish(!!(f && f.length)); }, function () { finish(false); });
      });
    },
    /* boot only: list = [{ spec, text, family }]. Sets BDAY.fonts.ready (all loaded or the
       timeout, real ms); a face that lands after the timeout emits 'fonts:late' once per family. */
    init: function (list, timeoutMs) {
      var fs = document.fonts, timedOut = false, late = {};
      if (!fs || typeof fs.load !== 'function') { BDAY.fonts.ready = Promise.resolve(); return BDAY.fonts.ready; }
      var all = (list || []).map(function (f) {
        return faces(f.spec, f.text).then(function (got) {
          if (timedOut && got && got.length && !late[f.family]) {
            late[f.family] = true;
            emit('fonts:late', { family: f.family });
          }
        }, noop);
      });
      BDAY.fonts.ready = new Promise(function (resolve) {
        var tm = setTimeout(function () { timedOut = true; resolve(); }, timeoutMs || 3000);
        Promise.all(all).then(function () { clearTimeout(tm); resolve(); });
      });
      return BDAY.fonts.ready;
    }
  };
})(window.BDAY = window.BDAY || {});
