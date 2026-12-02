/* js/core/countdown.js · BDAY.countdown: the optional lock until midnight of birthdayDate (SPEC 6.5.9).
   Ticks on real time (not the show clock), so a hidden tab still unlocks on time. */
(function (BDAY) {
  'use strict';
  var released = false;
  function pad(n) { return (n < 10 ? '0' : '') + n; }

  var C = {
    target: function () { return (BDAY.cfg && BDAY.cfg.birthday) || null; },
    locked: function () {
      var t = C.target();
      return !!t && BDAY.util.now() < t && !(BDAY.params && BDAY.params.preview) && !released;
    },
    parts: function (ms) {
      var s = Math.max(0, Math.ceil((+ms || 0) / 1000));
      return { days: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
    },
    text: function (p) {
      p = p || { days: 0, h: 0, m: 0, s: 0 };
      var clock = pad(p.h) + ':' + pad(p.m) + ':' + pad(p.s);
      if (p.days < 1) return clock;
      var prefix = BDAY.t(p.days === 1 ? 'countdown.oneDay' : 'countdown.manyDays', { n: p.days });
      return prefix === null ? pad(p.days * 24 + p.h) + ':' + pad(p.m) + ':' + pad(p.s) : prefix + ' ' + clock;
    },
    run: function (o) {
      o = o || {};
      var stopped = false, tm = 0, zeroDone = false;
      var call = function (fn, a, b) { if (typeof fn === 'function') { try { fn(a, b); } catch (e) { BDAY.util.fault('core:countdown', e); } } };
      var tick = function () {
        tm = 0;
        if (stopped) return;
        var t = C.target(), left = t ? t.getTime() - BDAY.util.now().getTime() : 0;
        if (left <= 0) {
          if (!zeroDone) {
            zeroDone = true;
            call(o.onTick, '00:00:00', { days: 0, h: 0, m: 0, s: 0 });
            call(o.onZero);
          }
          return;
        }
        var p = C.parts(left);
        call(o.onTick, C.text(p), p);
        tm = setTimeout(tick, ((left - 1) % 1000) + 1);
      };
      var offVis = BDAY.on('visibility', function (d) {
        if (d.hidden || stopped) return;
        if (tm) clearTimeout(tm);
        tick();
      });
      tick();
      return function () {
        stopped = true;
        if (tm) clearTimeout(tm);
        tm = 0;
        offVis();
      };
    },
    /* director only: after a replay the visit never locks again */
    release: function () { released = true; }
  };
  BDAY.countdown = C;
})(window.BDAY = window.BDAY || {});
