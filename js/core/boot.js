/* js/core/boot.js · the start sequence (SPEC 6.5.12). Loaded last; every step is isolated. */
(function (BDAY) {
  'use strict';
  var CORE = ['util', 'cfg', 't', 'notes', 'photos', 'clock', 'perf', 'audio', 'sfx', 'mic', 'fx', 'room', 'ui',
    'countdown', 'analytics', 'director', 'scene', 'fonts', 'params', 'env'];

  function report(err) {
    if (BDAY.util && BDAY.util.fault) BDAY.util.fault('boot', err); else console.error('[boot]', err);
  }
  function step(fn) { try { return fn(); } catch (err) { report(err); return undefined; } }
  function realWait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function broken() {
    var p = document.querySelector('.panel-note--broken');
    if (p) p.removeAttribute('hidden');
    console.error('[boot] config.js did not run: look for a typo');
  }
  function hud() {
    var el = BDAY.util.el('pre', { class: 'debug-hud', 'aria-hidden': 'true' });
    document.body.appendChild(el);
    var paint = function () {
      var s = BDAY.state, song = s.song || {};
      el.textContent = ['scene   ' + s.scene + ' · ' + s.phase + (s.busy ? ' (busy)' : ''),
        'step    ' + s.step + ' · ' + (s.lastAction || '-'),
        'frame   ' + BDAY.perf.frameMs + ' ms · ' + BDAY.perf.tier + '/' + BDAY.perf.level,
        'audio   ' + s.audio + ' · ' + (song.state || '-') + ' · ' + (BDAY.audio.el ? BDAY.audio.el.currentTime.toFixed(2) : '-') + ' s',
        'peak    ' + (s.peak && s.peak.timeline ? s.peak.timeline : '-'),
        'fx      ' + BDAY.fx.count() + (s.errors.length ? '\nerrors  ' + s.errors.length : '')].join('\n');
    };
    paint();
    BDAY.clock.every(250, paint);
  }
  function fontList() {
    var c = BDAY.cfg, t = BDAY.t;
    var words = function (keys) {
      return keys.map(function (k) { return t.has(k) ? t(k) || '' : ''; }).join(' ');
    };
    var hand = c.lines.join(' ') + ' ' + c.photos.map(function (p) { return p.caption; }).join(' ') + ' ' +
      words(['dark.cordLabel', 'dark.playRecord', 'record.projectorOn', 'projector.next', 'projector.bringCake', 'cake.strike',
        'cake.light', 'cake.hold', 'peak.openCard', 'card.next', 'card.lightsOff', 'card.readAll', 'letter.save',
        'letter.heading', 'curtain.replay', 'curtain.reply', 'curtain.replyNoName']);
    var script = [c.name, c.nickname, c.from].join(' ');
    return [
      { spec: '400 100px "Bungee Hairline"', text: (c.lights || '') + 'H', family: 'Bungee Hairline' },
      { spec: '400 1em "Courier Prime"', text: script, family: 'Courier Prime' },
      { spec: '700 1em "Courier Prime"', text: script, family: 'Courier Prime' },
      { spec: 'italic 400 1em "Courier Prime"', text: script, family: 'Courier Prime' },
      { spec: '700 1em "Shantell Sans"', text: hand, family: 'Shantell Sans' },
      { spec: '400 1em "Shrikhand"', text: words(['peak.title', 'curtain.title']), family: 'Shrikhand' }
    ];
  }
  async function panels() {
    var p = BDAY.params, t = BDAY.t;
    if (p.preview) {
      await Promise.race([BDAY.photos.ready, realWait(2500)]);
      var notes = BDAY.notes.list();
      if (notes.length) {
        await BDAY.ui.panel({ action: 'dismiss-notes', heading: t('rehearsal.heading'),
          lines: notes.map(function (n) { return n.text; }), footer: t('rehearsal.start') });
      }
    }
    if (p.scene) await BDAY.ui.panel({ action: 'roll', lines: [t('rehearsal.roll', { scene: p.scene })] });
  }

  async function boot() {
    /* 1. config and core present? */
    if (!window.BDAY_CONFIG || typeof window.BDAY_CONFIG !== 'object' || Array.isArray(window.BDAY_CONFIG) ||
      CORE.some(function (m) { return !BDAY[m]; })) { broken(); return; }
    window.addEventListener('error', function (e) { BDAY.util.fault('uncaught', e.error || e.message); });
    window.addEventListener('unhandledrejection', function (e) { BDAY.util.fault('uncaught', e.reason); });
    var root = document.documentElement, p = BDAY.params;
    /* 2. <html> attributes */
    step(function () {
      BDAY.util.initEnv();
      if (p.fast) root.setAttribute('data-fast', '');
      if (p.debug) root.setAttribute('data-debug', '');
      BDAY.state.version = BDAY.version;
      BDAY.state.fast = !!p.fast;
    });
    /* 3. config */
    var ok = step(function () {
      BDAY.cfg.init(window.BDAY_CONFIG, p);
      root.setAttribute('lang', BDAY.cfg.locale);
      var title = BDAY.t('meta.title');
      if (title !== null) document.title = title;
      return true;
    });
    if (!ok) { broken(); return; }
    /* 4. clock + perf, room, fx, audio, ui */
    step(function () { BDAY.clock.init(); });
    step(function () { BDAY.room.init(); });
    step(function () { BDAY.fx.init(document.querySelector('canvas.fx')); });
    step(function () { BDAY.audio.init(); });
    step(function () { BDAY.ui.init(); });
    /* 5. photos, 6. fonts */
    step(function () { BDAY.photos.preload(); });
    step(function () { BDAY.fonts.init(fontList(), 3000); });
    /* 7. scenes, the boot event, the HUD (analytics moved to 10) */
    step(function () { BDAY.director.init(); });
    step(function () { BDAY.emit('boot'); });
    if (p.debug) step(hud);
    /* 8. no flash of fallback faces that are about to arrive */
    await Promise.race([BDAY.fonts.ready, realWait(1500)]);
    /* 9. rehearsal panels, then the show */
    try { await panels(); } catch (err) { report(err); }
    step(function () { BDAY.director.start(); });
    /* 10. analytics last, once the cord is up and the main thread is idle: gtag.js is ~180 KB and
       runs a ~70 ms task that must not land on the opener's first second (8.3). The page view
       is still recorded. */
    await realWait(1200);
    step(function () {
      var go = function () { step(function () { BDAY.analytics.init(); }); };
      if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(go, { timeout: 3000 });
      else go();
    });
  }
  boot().catch(report);
})(window.BDAY = window.BDAY || {});
