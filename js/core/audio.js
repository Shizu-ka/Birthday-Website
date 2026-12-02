/* js/core/audio.js · BDAY.audio (the song, the gesture unlock, the song clock) and BDAY.sfx
   (synthesized effects) · SPEC 6.5.4. The song is never routed through Web Audio. */
(function (BDAY) {
  'use strict';
  var noop = function () {};
  var el = null, ctx = null, state = 'idle', userPaused = false, unlocked = false, silentDone = false;
  var fade = null, silenceToken = 0, everPlayed = false, wasPlaying = false, warned = {};
  var A = {};

  function M() { return (BDAY.cfg && BDAY.cfg.music) || { src: '', volume: 1, beat: 0.673 }; }
  function warnOnce(key, err) {
    if (warned[key]) return;
    warned[key] = true;
    try { console.warn('[audio] ' + key + ':', err && err.name ? err.name : err); } catch (e) { /* ignore */ }
  }
  function setVol(v) {
    if (!el || BDAY.env.volumeLocked) return;
    try { el.volume = BDAY.util.clamp(v, 0, 1); } catch (e) { /* ignore */ }
  }
  function songT() { return el ? Math.round((el.currentTime || 0) * 100) / 100 : 0; }
  function setState(s) {
    if (s) state = s;
    var on = (state === 'playing' || state === 'hushed') && !userPaused;
    var da = state === 'missing' ? 'missing' : on ? 'on' : 'off';
    document.documentElement.setAttribute('data-audio', da);
    BDAY.state.audio = da;
    BDAY.state.song = { state: state, t: songT() };
    BDAY.emit('audio', { state: state, userPaused: userPaused, everPlayed: everPlayed });
  }
  /* scripted = not inside her gesture; ?audio=blocked refuses every scripted play() */
  function playEl(scripted) {
    if (!el || state === 'missing') return Promise.resolve(false);
    if (scripted && BDAY.params.audio === 'blocked') return Promise.resolve(false);
    var p;
    try { el.muted = false; p = el.play(); } catch (e) { warnOnce('play', e); return Promise.resolve(false); }
    if (!p || typeof p.then !== 'function') return Promise.resolve(!el.paused);
    return p.then(function () { return true; }, function (err) { warnOnce('play', err); return false; });
  }
  function settle(ok) {
    if (state === 'missing') return false;
    if (userPaused) { try { el.pause(); } catch (e) { /* ignore */ } setState(); return false; }
    if (ok) { everPlayed = true; setState('playing'); }
    else { try { el.pause(); } catch (e) { /* ignore */ } setState('blocked'); }
    return ok;
  }
  function stopFade() {
    if (!fade) return;
    var f = fade;
    fade = null;
    f.off();
    f.resolve();
  }
  function fadeTo(target, ms) {
    stopFade();
    if (!el) return Promise.resolve();
    var from = el.volume, dur = Math.max(0, +ms || 0);
    if (BDAY.env.volumeLocked) return Promise.resolve();
    if (!dur) { setVol(target); return Promise.resolve(); }
    return new Promise(function (resolve) {
      var t = 0, f = { resolve: resolve, off: noop };
      f.off = BDAY.clock.frame(function (dt) {
        t += dt;
        var k = Math.min(1, t / dur);
        setVol(from + (target - from) * k);
        if (k < 1) return true;
        if (fade === f) fade = null;
        resolve();
        return false;
      });
      fade = f;
    });
  }
  /* hush / end: silence the script will lift (hushed) or the curtain's fade-out (ended) */
  function silence(to, ms, cut) {
    if (!el || (state !== 'playing' && state !== 'hushed')) return Promise.resolve();
    var token = ++silenceToken;
    setState(to);
    var pauseNow = function () {
      if (token !== silenceToken) return;
      try { el.pause(); } catch (e) { /* ignore */ }
      BDAY.state.song = { state: state, t: songT() };
    };
    if (!(ms > 0)) { stopFade(); pauseNow(); return Promise.resolve(); }
    if (BDAY.env.volumeLocked) {
      stopFade();
      if (cut === 'start') { pauseNow(); return Promise.resolve(); }
      return BDAY.clock.wait(ms).then(pauseNow);
    }
    return fadeTo(0, ms).then(pauseNow);
  }

  A.init = function () {
    var src = M().src;
    if (!src) { setState('missing'); return; }
    try {
      el = new Audio();
      el.preload = 'auto';
      el.loop = true;
      el.setAttribute('hidden', '');
      el.setAttribute('aria-hidden', 'true');
      el.addEventListener('error', function () {
        if (state === 'missing') return;
        BDAY.notes.add('musicFailed', { file: src });
        try { el.pause(); } catch (e) { /* ignore */ }
        setState('missing');
      });
      el.addEventListener('loadedmetadata', function () {
        var len = M().songLength;
        if (typeof len === 'number' && isFinite(el.duration) && Math.abs(el.duration - len) > 0.75) {
          BDAY.notes.add('songSync', { seconds: len });
        }
      });
      el.addEventListener('timeupdate', function () { BDAY.state.song = { state: state, t: songT() }; });
      el.src = src;
      document.body.appendChild(el);
      el.volume = 0.5;
      if (Math.abs(el.volume - 0.5) > 0.01) BDAY.env.volumeLocked = true;
      el.volume = 1;
      setVol(M().volume);
    } catch (e) {
      BDAY.util.fault('core:audio', e);
      el = null;
      setState('missing');
      return;
    }
    BDAY.on('visibility', function (d) {
      if (!el || state === 'missing') return;
      if (d.hidden) {
        wasPlaying = !el.paused;
        if (wasPlaying) { try { el.pause(); } catch (e) { /* ignore */ } }
      } else if (wasPlaying) {
        wasPlaying = false;
        if (!userPaused && (state === 'playing' || state === 'hushed')) {
          playEl(true).then(function (ok) { if (!ok && !userPaused) settle(false); });
        }
      }
    });
    setState('idle');
  };

  /* Synchronous, inside the gesture: the unmuted play()+pause() lifts WebKit's restriction on
     this element; the AudioContext is created / resumed and a one-sample buffer played once. */
  A.unlock = function (o) {
    var force = !!(o && o.force);
    try {
      if (el && state !== 'missing' && (!unlocked || force) && el.paused) {
        el.muted = false;
        var p = el.play();
        el.pause();
        if (p && p.catch) p.catch(noop);
      }
    } catch (e) { /* expected on some engines */ }
    unlocked = true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!ctx && AC) ctx = new AC();
      if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(noop);
      if (ctx && !silentDone) {
        silentDone = true;
        var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource();
        s.buffer = b;
        s.connect(ctx.destination);
        s.start(0);
        s.onended = function () { try { s.disconnect(); } catch (e) { /* ignore */ } };
      }
    } catch (e) { warnOnce('context', e); }
  };
  A.context = function () { return ctx; };
  A.state = function () { return state; };

  A.start = function (fromSec, o) {
    var level = o && o.level != null ? o.level : 1;
    if (!el || state === 'missing' || userPaused) return Promise.resolve(false);
    silenceToken++;
    stopFade();
    try {
      var from = +fromSec || 0;
      if (Math.abs((el.currentTime || 0) - from) > 0.05) el.currentTime = from;
    } catch (e) { /* ignore */ }
    setVol(level * M().volume);
    return playEl(true).then(settle);
  };
  A.resume = function (o) {
    var level = o && o.level != null ? o.level : 1;
    if (!el || state === 'missing' || userPaused) return Promise.resolve(false);
    silenceToken++;
    stopFade();
    setVol(level * M().volume);
    return playEl(true).then(settle);
  };
  A.seek = function (sec) {
    if (!el || state === 'missing') return Promise.resolve(false);
    return new Promise(function (resolve) {
      var done = false, tm = 0;
      var check = function () { if (!el.seeking && el.readyState >= 3) fin(true); };
      var fin = function (ok) {
        if (done) return;
        done = true;
        clearTimeout(tm);
        el.removeEventListener('seeked', check);
        el.removeEventListener('canplay', check);
        resolve(ok);
      };
      tm = setTimeout(function () { fin(!el.seeking && el.readyState >= 3); }, 1000);
      el.addEventListener('seeked', check);
      el.addEventListener('canplay', check);
      try { el.currentTime = Math.max(0, +sec || 0); } catch (e) { fin(false); }
    });
  };
  A.duck = function (k, ms) {
    if (!el || BDAY.env.volumeLocked) return Promise.resolve();
    return fadeTo(BDAY.util.clamp(+k || 0, 0, 1) * M().volume, ms == null ? 1000 : ms);
  };
  A.hush = function (ms, o) { return silence('hushed', ms == null ? 3000 : ms, (o && o.cut) || 'end'); };
  A.end = function (ms, o) { return silence('ended', ms == null ? 1600 : ms, (o && o.cut) || 'end'); };
  /* the toggle-music action, inside her gesture (never "scripted") */
  A.toggle = function () {
    if (!el || state === 'missing') return;
    if (!userPaused && (state === 'playing' || state === 'hushed')) {
      userPaused = true;
      silenceToken++;
      stopFade();
      try { el.pause(); } catch (e) { /* ignore */ }
      setState();
      return;
    }
    userPaused = false;
    setState();
    if (state === 'hushed') return; // stays silent until the script resumes it
    silenceToken++;
    stopFade();
    if (state === 'ended') setVol(0.5 * M().volume);
    else if (state !== 'playing') setVol(M().volume);
    playEl(false).then(settle);
  };
  A.reset = function () {
    silenceToken++;
    stopFade();
    userPaused = false;
    everPlayed = false;
    wasPlaying = false;
    if (el) {
      try { el.pause(); el.currentTime = 0; } catch (e) { /* ignore */ }
      setVol(M().volume);
    }
    setState(state === 'missing' ? 'missing' : 'idle');
  };
  A.sync = function () {
    var m = M(), B = m.beat, r = null;
    if (!el || state === 'missing') r = 'missing';
    else if (state === 'blocked') r = 'blocked';
    else if (userPaused || (state !== 'playing' && state !== 'hushed')) r = 'paused';
    else if (BDAY.clock.scale !== 1) r = 'fast';
    else if (typeof m.nameAt !== 'number' || typeof m.songLength !== 'number' || typeof B !== 'number' ||
      m.nameAt - 4 * B < 0) r = 'cue';
    else if (!(Math.abs(el.duration - m.songLength) <= 0.75)) r = 'length';
    return { sing: r === null, reason: r, B: B, nameAt: m.nameAt };
  };
  /* The song clock: currentTime − origin while the song advances; after 600 design ms without
     progress while it should be playing, it continues on the show clock ('wall') for good. */
  A.clock = function (originSec) {
    var origin = +originSec || 0, lastCT = null, lastAt = 0, wallBase = 0, wallAt = 0;
    var api = { source: 'song' };
    api.t = function () {
      var n = BDAY.clock.now();
      if (api.source === 'song') {
        var ct = el ? el.currentTime || 0 : 0;
        if (lastCT === null || ct !== lastCT) { lastCT = ct; lastAt = n; return ct - origin; }
        var should = el && state === 'playing' && !userPaused && !BDAY.clock.paused;
        if (!should || n - lastAt < 600) return ct - origin;
        api.source = 'wall';
        wallBase = ct;
        wallAt = lastAt;
      }
      return wallBase + (n - wallAt) / 1000 - origin;
    };
    return api;
  };
  var beatClocks = {};
  A.beat = function (originSec, B) {
    var key = String(+originSec || 0), c = beatClocks[key] || (beatClocks[key] = A.clock(originSec));
    var b = +B > 0 ? +B : M().beat, t = c.t();
    var index = Math.floor(t / b), phase = (t - index * b) / b;
    return { index: index, phase: phase };
  };

  Object.defineProperty(A, 'el', { enumerable: true, get: function () { return el; } });
  Object.defineProperty(A, 'unlocked', { enumerable: true, get: function () { return unlocked; } });
  Object.defineProperty(A, 'userPaused', { enumerable: true, get: function () { return userPaused; } });
  BDAY.audio = A;

  /* ---- effects: synthesized on the shared AudioContext, ~12 dB under the song ---- */
  var master = null, noiseBuf = null;
  function graph() {
    if (!master) { master = ctx.createGain(); master.connect(ctx.destination); }
    master.gain.value = 0.25 * M().volume;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
  }
  function filt(type, f, q) {
    var b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f; b.Q.value = q == null ? 1 : q;
    return b;
  }
  function perc(p, t, peak, attack, decay) {
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(peak, t + attack);
    p.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }
  function wire(src, nodes, out) {
    var all = [src].concat(nodes);
    for (var i = 0; i < all.length - 1; i++) all[i].connect(all[i + 1]);
    all[all.length - 1].connect(out);
    src.onended = function () { all.forEach(function (n) { try { n.disconnect(); } catch (e) { /* ignore */ } }); };
  }
  function noise(t, dur, filters, env, out, buf) {
    var s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf || noiseBuf;
    s.loop = !buf;
    env(g.gain);
    wire(s, filters.concat([g]), out);
    s.start(t, buf ? 0 : Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }
  function tone(t, dur, f0, f1, peak, out) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    perc(g.gain, t, peak, 0.005, dur - 0.005);
    wire(o, [g], out);
    o.start(t);
    o.stop(t + dur + 0.03);
  }
  function sweep(type, f0, f1, q, t, dur) {
    var b = filt(type, f0, q);
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(f1, t + dur);
    return b;
  }
  var R = {
    click: function (t, o) { noise(t, 0.03, [filt('bandpass', 2500, 1.4)], function (g) { perc(g, t, 0.9, 0.002, 0.028); }, o); },
    crackle: function (t, o) {
      tone(t, 0.06, 90, 50, 0.7, o);
      var len = Math.floor(ctx.sampleRate * 0.9), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
      var n = 14 + Math.floor(Math.random() * 22);
      for (var i = 0; i < n; i++) {
        var at = Math.floor(Math.random() * (len - 200)), amp = 0.2 + Math.random() * 0.8;
        for (var j = 0; j < 120; j++) d[at + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / 24);
      }
      noise(t + 0.06, 0.9, [filt('bandpass', 3500, 0.5)], function (g) { g.setValueAtTime(0.7, t); }, o, b);
    },
    kachunk: function (t, o) {
      tone(t, 0.12, 70, 60, 0.9, o);
      noise(t + 0.09, 0.04, [filt('bandpass', 1800, 2)], function (g) { perc(g, t + 0.09, 0.6, 0.002, 0.038); }, o);
    },
    strike: function (t, o) {
      noise(t, 0.18, [sweep('bandpass', 1200, 4000, 2.5, t, 0.18)], function (g) { perc(g, t, 0.7, 0.01, 0.17); }, o);
      noise(t + 0.15, 0.3, [filt('lowpass', 1400, 0.7)], function (g) {
        g.setValueAtTime(0.0001, t + 0.15); g.linearRampToValueAtTime(0.35, t + 0.27); g.exponentialRampToValueAtTime(0.0001, t + 0.45);
      }, o);
    },
    'catch': function (t, o) { noise(t, 0.12, [filt('lowpass', 900, 0.7)], function (g) { perc(g, t, 0.5, 0.02, 0.1); }, o); },
    clunk: function (t, o) {
      tone(t, 0.25, 55, 46, 1, o);
      noise(t + 0.015, 0.03, [filt('highpass', 3000, 0.7), filt('bandpass', 2400, 8)], function (g) { perc(g, t + 0.015, 0.8, 0.001, 0.029); }, o);
    },
    pop: function (t, o) {
      [0, 0.09].forEach(function (d) {
        noise(t + d, 0.04, [filt('bandpass', 1000, 1)], function (g) { perc(g, t + d, 0.9, 0.002, 0.038); }, o);
      });
    },
    flip: function (t, o) { noise(t, 0.14, [sweep('bandpass', 3000, 1000, 1.2, t, 0.14)], function (g) { perc(g, t, 0.45, 0.03, 0.11); }, o); },
    tick: function (t, o) {
      noise(t, 0.01, [filt('bandpass', 3000, 1)], function (g) { perc(g, t, 0.6, 0.001, 0.009); }, o);
      tone(t, 0.3, 120, 118, 0.08, o);
    }
  };
  BDAY.sfx = {
    play: function (id, o) {
      try {
        if (!ctx || !unlocked || userPaused || !R[id]) return;
        if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(noop);
        graph();
        var out = ctx.createGain();
        out.gain.value = o && o.gain != null ? +o.gain : 1;
        out.connect(master);
        R[id](ctx.currentTime + 0.005, out);
        setTimeout(function () { try { out.disconnect(); } catch (e) { /* ignore */ } }, 1600);
      } catch (e) { BDAY.util.fault('core:audio', e); }
    }
  };
})(window.BDAY = window.BDAY || {});
