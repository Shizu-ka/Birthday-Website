/* js/scenes/curtain.js · scene 7 `curtain`: one light stays on (SPEC 2.7, 7.3)
   t = 0 (the lights-off tap): the sign switches off backwards, the room falls to moonlight, the song fades,
   the chrome dims; the table shot fades after the cards. t = 2.2 s: tick, the ghost light switches on.
   Then the direction, the title (the second and last Shrikhand line), the playbill and credit, and at
   4.4 s the ways forward: Start from the top, Read it all at once, Write back, light the candles again.
   Nothing animates once it is lit. */
(function (BDAY) {
  'use strict';
  var VB_W = 120, VB_H = 300, BULB_Y = 74 / 300; /* the art's viewBox and where the bulb sits in it */
  var lamp, glow, bulb, lit, dir, title, playbill, credit, replay, read, reply, relight;
  var spot = null, on = false, WAIT = 'curtain-wait', UNLIT = 0.35, gaffers;
  var LAND = '(orientation: landscape) and (max-height: 500px)';

  function U() { return BDAY.util; }
  /* lines read as one announcement: a full stop between them, unless a line already ends a sentence ("Happy birthday, Baabyy.") */
  function spoken(parts) {
    return parts.map(function (s) { return String(s || '').trim(); }).filter(Boolean).map(function (s, i, all) {
      return i < all.length - 1 && !/[.!?\u2026:;]["'\u2019\u201D)]*$/.test(s) ? s + '.' : s;
    }).join(' ');
  }
  function still(el) { if (el && el.getAnimations) el.getAnimations().forEach(function (a) { a.cancel(); }); }
  function fade(el, to, ms) {
    if (!el) return Promise.resolve();
    var from = parseFloat(getComputedStyle(el).opacity);
    still(el);
    el.style.opacity = String(to);
    if (!(ms > 0) || !isFinite(from) || Math.abs(from - to) < 0.01) return Promise.resolve();
    return U().animate(el, [{ opacity: from }, { opacity: to }], { ms: ms, fill: 'backwards', reduced: 'run', easing: U().EASE.inout });
  }
  function wish() {
    var w = BDAY.show && BDAY.show.wishTime;
    return w instanceof Date && !isNaN(w.getTime()) ? w : U().now();
  }
  function words() {
    var w = wish();
    [dir, title, playbill, credit].forEach(function (n) { n.removeAttribute('hidden'); n.classList.add(WAIT); });
    BDAY.ui.text(dir, 'curtain.direction');
    BDAY.ui.text(title, 'curtain.title');
    /* the date and the time never break inside themselves; the playbill may wrap between them */
    BDAY.ui.text(playbill, 'curtain.playbill', { date: U().fmtDate(w).replace(/\s/g, '\u00a0'), time: U().fmtTime(w).replace(/\s/g, '\u00a0') });
    BDAY.ui.text(credit, 'curtain.credit');
  }
  /* her name in the title: several words wrap at the spaces; a single word too long for the line steps the title
     down until it fits (never below --step-1) before it would ever break inside her name */
  function fitTitle() {
    var n = title.style, room = title.parentNode ? title.parentNode.clientWidth : 0;
    n.fontSize = '';
    if (!title.textContent || !(room > 0)) return;
    n.overflowWrap = 'normal';
    n.width = 'min-content';
    var word = title.scrollWidth, fs = parseFloat(getComputedStyle(title).fontSize);
    n.overflowWrap = n.width = '';
    if (word > room && fs > 0) n.fontSize = 'max(var(--step-1), ' + Math.floor(fs * room / word * 10) / 10 + 'px)';
  }
  function controls() { return [replay, read, reply, relight].filter(Boolean); }
  function offers(b) { return b !== read || (BDAY.cfg.cards && BDAY.cfg.cards.length > 0); }

  /* ---- layout: measure the dock's final state in a hidden clone, then stand the lamp above it,
     its bulb at 30 % of the height on phones and 34 % on desktop when there is room ---- */
  function measure(ctx) {
    var c = ctx.dock.cloneNode(true), r = null;
    Array.prototype.forEach.call(c.querySelectorAll('[data-action]'), function (n) { n.removeAttribute('data-action'); });
    c.setAttribute('aria-hidden', 'true');
    c.setAttribute('inert', '');
    c.style.cssText = 'visibility:hidden';
    ctx.ui.appendChild(c);
    try {
      /* every part that will be on screen at 4.4 s: the lines that have words, the controls on offer */
      Array.prototype.forEach.call(c.querySelectorAll('[data-part]'), function (n) {
        var p = n.getAttribute('data-part');
        var shown = p === 'text' ? !!n.textContent : p === 'read' ? offers(read) : true;
        if (shown) n.removeAttribute('hidden'); else n.setAttribute('hidden', '');
      });
      var b = c.getBoundingClientRect(), first = c.querySelector('[data-part]:not([hidden])');
      r = { top: b.top, left: b.left, width: b.width, first: first ? first.getBoundingClientRect().top : b.top };
    } catch (err) { U().fault('scene:curtain', err); }
    ctx.ui.removeChild(c);
    return r;
  }
  function layout(ctx) {
    fitTitle();
    var W = window.innerWidth || 390, H = window.innerHeight || 844, m = measure(ctx);
    var chrome = parseFloat(U().token('--chrome-h')) || 48, top = chrome + 24, bottom = H - 16, right = W;
    var land = false;
    try { land = window.matchMedia(LAND).matches; } catch (e) { land = false; }
    var d = ctx.dock.style;
    d.top = d.bottom = d.justifyContent = '';
    if (m && m.width) {
      if (land) right = m.left - 12; /* landscape phones: the lamp stands left of the dock */
      else {
        bottom = m.top - 20;
        /* pinned at its final top, the dock grows downwards: the controls arrive without pushing the bill up */
        d.top = Math.round(m.first) + 'px';
        d.bottom = 'auto';
        d.justifyContent = 'flex-start';
      }
    }
    var room = bottom - top, size = function (y) { return Math.min(H * 0.5, 460, (bottom - y) / (1 - BULB_Y), (y - top) / BULB_Y); };
    /* the bulb at 34 % on wide screens, or up to 30 % when the whole bill (credit, reply) would shrink the lamp:
       the one light left on must not become a small thing in a big dark room */
    var want = H * (W >= 760 ? 0.34 : 0.3), F = size(want);
    if (W >= 760 && F < H * 0.24 && size(H * 0.3) > F) { want = H * 0.3; F = size(want); }
    if (!(F >= 150)) {
      /* a short phone with the whole bill (credit, reply): the lamp takes the room there is below the string
         lights; only when that is under 72 px does it move up among them (never into the chrome), and at its
         smallest the dark feet may stand behind the words */
      if (room < 72) { top = chrome + 8; room = bottom - top; }
      F = U().clamp(room, 64, 150);
    }
    var by = F <= room ? U().clamp(want, top + F * BULB_Y, bottom - F * (1 - BULB_Y)) : top + F * BULB_Y, w = F * VB_W / VB_H;
    lamp.style.width = w.toFixed(1) + 'px';
    lamp.style.left = (right / 2 - w / 2).toFixed(1) + 'px';
    lamp.style.top = (by - F * BULB_Y).toFixed(1) + 'px';
    spot = { x: Math.round(right / 2), y: Math.round(by) };
    if (on) BDAY.room.place({ spot: { x: spot.x, y: spot.y, r: '38vmin' } });
  }

  /* ---- art: the ghost light, a bare bulb in a wire cage on a thin stand (viewBox 120 × 300). The fixture is
     dark metal that the moon barely finds; .curtain-lit warms the wires near the bulb, .curtain-glow is the one
     static Tungsten glow. Literal colours are its metal, glass and cable. ---- */
  var CAGE = '<ellipse cx="60" cy="79" rx="30" ry="47"/><ellipse cx="60" cy="79" rx="15" ry="47"/><path d="M60 32 V126"/>' +
    '<ellipse cx="60" cy="55" rx="26" ry="4.2"/><ellipse cx="60" cy="79" rx="30" ry="5"/><ellipse cx="60" cy="103" rx="26" ry="4.2"/>';
  var ART = '<defs>' +
    '<radialGradient id="curtain-glow"><stop offset="0" class="curtain-s-core"/><stop offset=".16" class="curtain-s-hot"/>' +
    '<stop offset=".45" class="curtain-s-warm"/><stop offset="1" class="curtain-s-off"/></radialGradient>' +
    '<radialGradient id="curtain-glass" cx=".5" cy=".42" r=".62"><stop offset="0" class="curtain-s-core"/><stop offset=".55" class="curtain-s-wick"/>' +
    '<stop offset="1" class="curtain-s-edge"/></radialGradient>' +
    '<radialGradient id="curtain-warm" gradientUnits="userSpaceOnUse" cx="60" cy="72" r="66"><stop offset="0" class="curtain-s-hot"/>' +
    '<stop offset=".6" class="curtain-s-warm"/><stop offset="1" class="curtain-s-off"/></radialGradient>' +
    '<linearGradient id="curtain-pole" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="curtain-s-hot"/><stop offset=".5" class="curtain-s-off"/></linearGradient>' +
    '</defs>' +
    '<g class="curtain-glow"><circle cx="60" cy="74" r="104" fill="url(#curtain-glow)"/></g>' +
    '<g class="curtain-fixture" fill="none" stroke="#454a5e" stroke-width="1.6" stroke-linecap="round">' +
    '<path d="M67 116 C80 146 66 200 66 248 C66 276 84 290 116 296" stroke="#202336" stroke-width="1.4"/>' +
    '<path d="M53 25 Q60 12 67 25 M60 25 V32"/>' + CAGE +
    '<rect x="51.5" y="100" width="17" height="18" rx="2" fill="#262938"/><path d="M52 105.5 H68 M52 110 H68 M52 114 H68" stroke="#363a4c" stroke-width="1"/>' +
    '<rect x="56" y="124" width="8" height="8" rx="1.5" fill="#262938"/>' +
    '<rect x="58.6" y="132" width="2.8" height="130" rx="1" fill="#30334a" stroke="none"/>' +
    '<path d="M60 262 L22 294 M60 262 L98 294 M60 262 L60 288" stroke="#30334a" stroke-width="2.6"/>' +
    '<circle cx="60" cy="262" r="3.6" fill="#30334a" stroke="none"/></g>' +
    '<g class="curtain-lit" fill="none" stroke="url(#curtain-warm)" stroke-width="1.7" stroke-linecap="round">' + CAGE +
    '<path d="M52 100.7 H68" stroke-width="1.1"/><rect x="58.6" y="132" width="2.8" height="96" fill="url(#curtain-pole)" stroke="none"/></g>' +
    '<g class="curtain-bulb"><path d="M60 46 C72 46 77 56 76 66 C75 77 68 83 67.5 92 L67.5 100 H52.5 L52.5 92 C52 83 45 77 44 66 C43 56 48 46 60 46 Z" fill="url(#curtain-glass)"/>' +
    '<path d="M56 98 L55 72 M64 98 L65 72" class="curtain-wire" stroke-width=".8" fill="none"/>' +
    '<path d="M54 71 C56 62 58 62 60 71 C62 62 64 62 66 71" class="curtain-filament" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>';

  function lampOff() {
    on = false;
    [lamp, glow, bulb, lit].forEach(function (n) { still(n); n.style.opacity = '0'; });
  }
  function quiet() {
    lampOff();
    [dir, title, playbill, credit].forEach(function (n) { still(n); n.style.opacity = ''; n.classList.add(WAIT); });
    title.style.fontSize = '';
    controls().forEach(function (n) { still(n); n.style.opacity = ''; n.setAttribute('hidden', ''); });
  }
  /* a line of the bill: it has held its place since the start; now it fades in (and rises 6 px, not under
     reduced motion; the title never rises) */
  function line(el, ms, rise) {
    if (!el || el.hasAttribute('hidden') || !el.textContent) return;
    el.classList.remove(WAIT);
    var kf = rise && !BDAY.env.reducedMotion ? [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }] : [{ opacity: 0 }, { opacity: 1 }];
    U().animate(el, kf, { ms: ms, fill: 'backwards', reduced: 'run' });
  }
  function reveal(el, o) { if (el) BDAY.ui.show(el, o); }

  BDAY.scene('curtain', {
    phases: ['fading', 'ghost'],
    entry: { action: 'lights-off', label: 'card.lightsOff', via: 'cut' },
    mount: function (root, ctx) {
      var el = U().el, ui = BDAY.ui, c = BDAY.cfg;
      lamp = U().svg('svg', { class: 'curtain-lamp', viewBox: '0 0 ' + VB_W + ' ' + VB_H, 'aria-hidden': 'true', focusable: 'false' });
      lamp.innerHTML = ART;
      glow = lamp.querySelector('.curtain-glow');
      bulb = lamp.querySelector('.curtain-bulb');
      lit = lamp.querySelector('.curtain-lit');
      root.appendChild(lamp);

      dir = el('p', { class: 'direction', 'data-part': 'text', hidden: true });
      title = el('p', { class: 'display display--curtain curtain-title', 'data-part': 'text', hidden: true });
      playbill = el('p', { class: 'label curtain-playbill', 'data-part': 'text', hidden: true });
      credit = el('p', { class: 'note', 'data-part': 'text', hidden: true });
      var bill = el('div', { class: 'curtain-bill' }, dir, title, playbill, credit);
      replay = ui.tape('curtain.replay', 'replay');
      read = ui.tape('card.readAll', 'read-all', { variant: 'gaffer' });
      reply = c.replyLink ? ui.linkTape(c.from ? 'curtain.reply' : 'curtain.replyNoName', c.replyLink, 'reply') : null;
      relight = ui.ghost('curtain.relight', 'relight');
      controls().forEach(function (b) { b.setAttribute('data-part', b === read ? 'read' : 'ctl'); });
      /* the gaffer row leaves the layout when it has nothing to hold (no cards and no reply link) */
      gaffers = el('div', { class: 'dock__row curtain-gaffers', hidden: !(offers(read) || reply) }, read, reply);
      var acts = el('div', { class: 'curtain-acts' }, el('div', { class: 'dock__row' }, replay), gaffers, relight);
      ctx.dock.appendChild(bill);
      ctx.dock.appendChild(acts);
      ctx.action('replay', function () { BDAY.director.replay(); });
      ctx.action('relight', function () { BDAY.director.relight(); });
    },
    enter: function (ctx) {
      var rd = ctx.reduced;
      quiet();
      words();
      layout(ctx);
      /* t = 0: everything goes out except the moon */
      if (BDAY.sign && typeof BDAY.sign.off === 'function') {
        var p = BDAY.sign.off(rd ? { reverse: false, ms: 200 } : { reverse: true });
        if (p && typeof p.then === 'function') p.then(null, function (err) { U().fault('scene:curtain', err); });
      }
      BDAY.room.set({ moon: 0.3, warm: 0, festoon: 0, candle: 0, spill: 0, spot: 0 });
      /* the song fades with the room (on iOS it is cut when the room is dark). After a deep link the song may
         still be starting: end it as soon as it plays, unless she turned it back on herself. */
      var t0 = BDAY.clock.now(), sung = /^(playing|hushed)$/.test(BDAY.audio.state());
      BDAY.audio.end(1600, { cut: 'end' });
      if (!sung) {
        ctx.on(BDAY, 'audio', function (d) {
          if (sung || !d || d.state !== 'playing' || BDAY.state.lastAction === 'toggle-music') return;
          sung = true;
          BDAY.audio.end(Math.max(200, 1600 - (BDAY.clock.now() - t0)), { cut: 'end' });
        });
      }
      BDAY.ui.chrome.mode('dim');
      ctx.on(BDAY, 'fonts:late', function () { layout(ctx); });
      /* the cards go first (their own exit), then the table fades into the dark (1.2 s) */
      /* the fixture is only a shape in the moonlight until the tick: a hint of a stand, never a line drawing that
         gives the moment away; the bulb then lights it, so stand and glow come up together */
      ctx.at(600, function () {
        BDAY.director.shotState('table', 'gone');
        fade(lamp, UNLIT, 1000);
      });
      ctx.at(2200, function () {
        on = true;
        BDAY.sfx.play('tick');
        if (spot) BDAY.room.place({ spot: { x: spot.x, y: spot.y, r: '38vmin' } });
        BDAY.room.cue('ghost', { ms: rd ? 200 : 600 });
        [lamp, glow, bulb, lit].forEach(function (n) { fade(n, 1, 600); });
      });
      ctx.at(2800, function () { line(dir, 300, true); if (dir.textContent) BDAY.ui.say(dir.textContent); });
      ctx.at(3400, function () { line(title, 400, false); });
      ctx.at(3800, function () {
        line(playbill, 300, true);
        line(credit, 300, true);
        BDAY.ui.say(spoken([title.textContent, playbill.textContent, credit.textContent]));
      });
      ctx.at(4400, function () {
        ctx.phase('ghost');
        [read, reply, relight].forEach(function (b) { if (b && offers(b)) reveal(b); });
        reveal(replay, { focus: true });
      });
    },
    resize: function (ctx) { layout(ctx); },
    reset: function (ctx) {
      quiet();
      if (ctx && ctx.dock) { var d = ctx.dock.style; d.top = d.bottom = d.justifyContent = ''; }
    }
  });
})(window.BDAY = window.BDAY || {});
