/* js/scenes/record.js · scene 2 `record`: the record (SPEC 2.2, 7.2 · WP1 gate-and-record).
   A record player on a stool, seen from above at three-quarters. The deck is drawn in top view and
   squashed by CSS; the record and the tonearm are their own layers inside it, so the 33 1/3 rpm spin
   and the 600 ms arm swing run on the compositor. t = 0 is the "Put the record on" tap:
   0.6 s arm + spin-up, 1.2 s crackle, 2.0 s the song from 0:00, 2.4 s the line, 4.6 s the tape. */
(function (BDAY) {
  'use strict';
  var R = {}, S = { result: null, due: false, key: null, started: false, seq: [], land: false };
  /* geometry, in top-view units of the deck (360 x 270): platter centre and radius, the record,
     the tonearm pivot; the arm swing lands the stylus on the outer groove (L = 200, r = 108) */
  var DECK = { w: 360, d: 270 }, PLAT = { x: 150, y: 132, r: 118 }, DISC = 114, PIVOT = { x: 318, y: 58 }, SWING = 33.9;
  /* the rig: 400 x 330 screen units; the deck's top plane starts at y 34, squashed by --record-k */
  var RIG = { w: 400, h: 330, x: 20, y: 34 };

  function grooves() {
    var s = '';
    for (var r = 108; r > 45; r -= 2.2) s += '<circle r="' + r.toFixed(1) + '"/>';
    return s;
  }
  var BASE = '<svg viewBox="0 0 400 330" aria-hidden="true" focusable="false"><defs>' +
    '<filter id="record-soft" x="-30%" y="-300%" width="160%" height="700%"><feGaussianBlur stdDeviation="6"/></filter>' +
    '<linearGradient id="record-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E3A21"/><stop offset=".45" stop-color="#3B2314"/><stop offset="1" stop-color="#1E120A"/></linearGradient>' +
    '<linearGradient id="record-front-x" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".16" stop-color="#000" stop-opacity="0"/><stop offset=".84" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient>' +
    '<linearGradient id="record-seat-side" x1="0" x2="1"><stop offset="0" stop-color="#1A110A"/><stop offset=".5" stop-color="#4A2F1C"/><stop offset="1" stop-color="#1A110A"/></linearGradient>' +
    '<radialGradient id="record-seat-top" cx=".5" cy=".15" r=".9"><stop offset="0" stop-color="#6B4428"/><stop offset=".6" stop-color="#3A2416"/><stop offset="1" stop-color="#21140C"/></radialGradient>' +
    '<linearGradient id="record-leg" x1="0" x2="1"><stop offset="0" stop-color="#170E08"/><stop offset=".45" stop-color="#4A3020"/><stop offset="1" stop-color="#170E08"/></linearGradient></defs>' +
    '<ellipse cx="200" cy="318" rx="150" ry="8" fill="#000" opacity=".6" filter="url(#record-soft)"/>' +
    '<path d="M200 236L201 306" stroke="#1D120B" stroke-width="9" stroke-linecap="round"/>' +
    '<path d="M124 238L96 316M276 238L304 316" stroke="url(#record-leg)" stroke-width="11" stroke-linecap="round"/>' +
    '<path d="M110 280Q200 299 290 280" stroke="#2A1A0F" stroke-width="5" fill="none"/>' +
    '<path d="M70 214V228A130 26 0 0 0 330 228V214Z" fill="url(#record-seat-side)"/>' +
    '<ellipse cx="200" cy="214" rx="130" ry="26" fill="url(#record-seat-top)"/>' +
    '<path d="M76 224A130 26 0 0 0 324 224" stroke="#FFCF96" stroke-opacity=".22" stroke-width="1.2" fill="none"/>' +
    '<ellipse cx="200" cy="204" rx="150" ry="12" fill="#000" opacity=".55" filter="url(#record-soft)"/>' +
    '<path id="record-face" d="M20 149.9A18 8.28 0 0 0 38 158.2H362A18 8.28 0 0 0 380 149.9V183.9A18 8.28 0 0 1 362 192.2H38A18 8.28 0 0 1 20 183.9Z" fill="url(#record-front)"/>' +
    '<use href="#record-face" fill="url(#record-front-x)"/>' +
    '<path d="M38 158.9H362" stroke="#FFD19A" stroke-opacity=".55" stroke-width="1.3"/>' +
    '<path d="M38 191.6H362" stroke="#000" stroke-opacity=".4"/>' +
    '<rect x="172" y="172" width="56" height="3" rx="1.5" fill="#D8D0C2" opacity=".3"/>' +
    '<rect x="42" y="191" width="26" height="7" rx="2" fill="#110B09"/><rect x="332" y="191" width="26" height="7" rx="2" fill="#110B09"/></svg>';
  var KNOB = '<stop offset="0" stop-color="#F2ECE0"/><stop offset=".6" stop-color="#A39D93"/><stop offset="1" stop-color="#4E4A45"/>';
  var DECK_SVG = '<svg viewBox="0 0 360 270" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="record-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7A4D2C"/><stop offset=".6" stop-color="#5B371F"/><stop offset="1" stop-color="#4A2C18"/></linearGradient>' +
    '<radialGradient id="record-wood-lit" cx=".42" cy="0" r=".95"><stop offset="0" stop-color="#FFB25B" stop-opacity=".28"/><stop offset="1" stop-color="#FFB25B" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="record-band" x1="0" x2="1"><stop offset="0" stop-color="#2A2826"/><stop offset=".5" stop-color="#8C867D"/><stop offset="1" stop-color="#2A2826"/></linearGradient>' +
    '<radialGradient id="record-platter" cx=".45" cy=".3" r=".75"><stop offset="0" stop-color="#ECE6DA"/><stop offset=".7" stop-color="#B5AFA5"/><stop offset="1" stop-color="#77726B"/></radialGradient>' +
    '<radialGradient id="record-knob" cx=".4" cy=".35" r=".7">' + KNOB + '</radialGradient>' +
    '<radialGradient id="record-pilot-g"><stop offset="0" stop-color="#FFE2B0"/><stop offset=".35" stop-color="#FFB25B" stop-opacity=".6"/><stop offset="1" stop-color="#FFB25B" stop-opacity="0"/></radialGradient></defs>' +
    '<rect width="360" height="270" rx="18" fill="url(#record-wood)"/><rect width="360" height="270" rx="18" fill="url(#record-wood-lit)"/>' +
    '<g fill="none" stroke="#2B170B" stroke-opacity=".25" stroke-width="1.2"><path d="M0 30C80 26 190 36 360 28"/><path d="M0 74C110 66 220 80 360 70"/>' +
    '<path d="M0 118C90 112 230 124 360 114"/><path d="M0 166C120 158 210 172 360 162"/><path d="M0 214C100 206 240 220 360 210"/><path d="M0 248C130 244 220 254 360 246"/></g>' +
    '<rect x="1" y="1" width="358" height="268" rx="17" fill="none" stroke="#FFD7A3" stroke-opacity=".14" stroke-width="2"/>' +
    '<circle cx="150" cy="146" r="118" fill="url(#record-band)"/><circle cx="150" cy="132" r="118" fill="url(#record-platter)"/>' +
    '<circle cx="150" cy="132" r="116" fill="#121115"/>' +
    '<circle cx="318" cy="58" r="24" fill="#19171B"/><circle cx="318" cy="58" r="17" fill="url(#record-knob)"/>' +
    '<rect x="327" y="226" width="12" height="18" rx="3" fill="#2A272C"/><path d="M328 229h10" stroke="#8C867D" stroke-width="1.5"/>' +
    '<circle cx="34" cy="238" r="14" fill="#19171B"/><circle cx="34" cy="238" r="10.5" fill="url(#record-knob)"/><path d="M34 238V229" stroke="#4E4A45" stroke-width="2"/>' +
    '<circle cx="62" cy="244" r="4" fill="#3A2A20"/>' +
    '<g class="record-pilot"><circle cx="62" cy="244" r="16" fill="url(#record-pilot-g)"/><circle cx="62" cy="244" r="3.4" fill="#FFE2B0"/></g></svg>';
  var DISC_SVG = '<svg viewBox="-114 -114 228 228" aria-hidden="true" focusable="false"><defs>' +
    '<radialGradient id="record-vinyl"><stop offset="0" stop-color="#1B1B20"/><stop offset=".45" stop-color="#0F0F13"/><stop offset="1" stop-color="#08080B"/></radialGradient>' +
    '<radialGradient id="record-label-shade" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#FFF" stop-opacity=".18"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></radialGradient></defs>' +
    '<circle r="114" fill="url(#record-vinyl)"/><circle r="112.6" fill="none" stroke="#2D2C33" stroke-width="1.4"/>' +
    '<g fill="none" stroke="#26252C" stroke-width=".5">' + grooves() + '</g>' +
    '<g fill="none" stroke="#050507" stroke-width="1.8"><circle r="93"/><circle r="79"/><circle r="64"/></g>' +
    '<circle r="44" fill="none" stroke="#1C1B21"/>' +
    '<circle r="40" style="fill:var(--c-surprise)"/><circle r="40" fill="url(#record-label-shade)"/>' +
    '<g style="stroke:var(--c-wick);fill:none" stroke-linecap="round"><circle r="36.4" stroke-opacity=".5" stroke-width=".8"/>' +
    '<path d="M-17-22H17" stroke-width="3.2" opacity=".9"/><path d="M-10-15H10" stroke-width="1.8" opacity=".6"/>' +
    '<path d="M-22 15A26 26 0 0 0 22 15" stroke-width="1.3" opacity=".55"/></g>' +
    '<g style="fill:var(--c-wick)"><circle cy="24" r="2.4" opacity=".85"/><circle cx="25" cy="5" r="1.6" opacity=".7"/></g>' +
    '<circle r="3.4" fill="#D9D2C4"/><circle r="1.3" fill="#8F897F"/></svg>';
  var SHEEN_SVG = '<svg viewBox="-114 -114 228 228" aria-hidden="true" focusable="false"><defs>' +
    '<radialGradient id="record-sheen-g" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="114"><stop offset="0" stop-color="#FFD9A6" stop-opacity="0"/>' +
    '<stop offset=".38" stop-color="#FFD9A6" stop-opacity="0"/><stop offset=".62" stop-color="#FFD9A6" stop-opacity=".2"/>' +
    '<stop offset=".86" stop-color="#FFD9A6" stop-opacity=".07"/><stop offset="1" stop-color="#FFD9A6" stop-opacity="0"/></radialGradient></defs>' +
    '<path d="M0 0L-42-106A114 114 0 0 1 42-106Z" fill="url(#record-sheen-g)"/>' +
    '<path d="M0 0L-36 108A114 114 0 0 0 36 108Z" fill="url(#record-sheen-g)" opacity=".55"/>' +
    '<path d="M-80-81A114 114 0 0 1 80-81" stroke="#FFD9A6" stroke-opacity=".25" stroke-width="1.2" fill="none"/></svg>';
  var ARM_SVG = '<svg viewBox="0 0 360 270" preserveAspectRatio="none" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="record-tube" gradientUnits="userSpaceOnUse" x1="315" y1="0" x2="321" y2="0"><stop offset="0" stop-color="#77726B"/><stop offset=".5" stop-color="#F1ECE2"/><stop offset="1" stop-color="#6D6862"/></linearGradient>' +
    '<radialGradient id="record-weight" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#E9E3D7"/><stop offset=".6" stop-color="#9C968C"/><stop offset="1" stop-color="#4A4642"/></radialGradient>' +
    '<radialGradient id="record-cap" cx=".4" cy=".35" r=".7">' + KNOB + '</radialGradient></defs>' +
    '<path d="M323 64L323 242" stroke="#000" stroke-opacity=".35" stroke-width="6" stroke-linecap="round"/>' +
    '<rect x="308" y="14" width="20" height="28" rx="4" fill="url(#record-weight)"/><path d="M318 42V52" stroke="#6B665F" stroke-width="4"/>' +
    '<path d="M318 58L318 236" stroke="url(#record-tube)" stroke-width="5" stroke-linecap="round"/>' +
    '<g transform="rotate(22 318 236)"><rect x="311.5" y="230" width="13" height="28" rx="2.5" fill="#232127"/>' +
    '<rect x="313.5" y="247" width="9" height="10" rx="1.5" fill="#CFC8BB"/><path d="M324.5 233l9-3" stroke="#C9C2B6" stroke-width="2" stroke-linecap="round"/></g>' +
    '<circle cx="318" cy="58" r="9.5" fill="url(#record-cap)"/><circle cx="318" cy="58" r="3" fill="#6B665F"/></svg>';

  function pct(a, b) { return (a / b * 100).toFixed(4) + '%'; }
  function art(cls, svg, style) {
    var n = BDAY.util.el('div', { class: cls, style: style || null });
    n.innerHTML = svg;
    return n;
  }

  /* ---- the line under the record: playing, blocked (the toggle offers "Play music") or missing ---- */
  function currentKey() {
    var st = BDAY.audio.state();
    if (st === 'missing') return 'record.missing';
    if (st === 'playing' || st === 'hushed' || st === 'ended') return 'record.playing';
    return S.result ? 'record.playing' : 'record.blocked';
  }
  function setNote(key) {
    if (key === S.key) return;
    S.key = key;
    if (!BDAY.ui.text(R.note, key, null, { say: true })) return;
    if (R.note.hidden) BDAY.ui.show(R.note);
  }
  function note(ctx) { if (S.due && S.result !== null && ctx.isCurrent()) setNote(currentKey()); }
  function start(ctx) {
    if (S.started) return;
    S.started = true;
    BDAY.audio.start(0).then(function (ok) {
      if (!ctx.isCurrent()) return;
      S.result = !!ok;
      note(ctx);
    });
  }
  function tape(ctx) {
    S.seq.forEach(function (id) { ctx.cancel(id); });
    S.seq = [];
    var f = ctx.forward();
    if (f) { R.tape.setAttribute('data-action', f.action); BDAY.ui.label(R.tape, f.label); }
    ctx.phase('ready');
    BDAY.ui.show(R.tape, { focus: true });
  }
  function landscape() { return window.innerWidth > window.innerHeight; }

  BDAY.scene('record', {
    phases: ['spinning', 'ready'],
    entry: { action: 'play-record', label: 'dark.playRecord', via: 'dip' },
    mount: function (root, ctx) {
      var el = BDAY.util.el;
      var box = { left: pct(PLAT.x - DISC, DECK.w), top: pct(PLAT.y - DISC, DECK.d), width: pct(2 * DISC, DECK.w), height: pct(2 * DISC, DECK.d) };
      R.disc = art('record-disc', DISC_SVG, box);
      R.arm = art('record-arm', ARM_SVG, { transformOrigin: pct(PIVOT.x, DECK.w) + ' ' + pct(PIVOT.y, DECK.d), '--record-swing': SWING + 'deg' });
      R.plane = el('div', { class: 'record-plane', style: { left: pct(RIG.x, RIG.w), top: pct(RIG.y, RIG.h), width: pct(DECK.w, RIG.w), height: pct(DECK.d, RIG.h) } },
        art('record-deck', DECK_SVG), R.disc, art('record-sheen', SHEEN_SVG, box), R.arm);
      R.rig = el('div', { class: 'record-rig', 'aria-hidden': 'true' }, art('record-base', BASE), R.plane);
      root.appendChild(R.rig);
      R.note = el('p', { class: 'direction', hidden: true });
      R.tape = BDAY.ui.tape('record.projectorOn', 'projector-on');   // re-labelled from ctx.forward() when it appears
      ctx.dock.appendChild(R.note);
      ctx.dock.appendChild(R.tape);
      var go = function () { ctx.next(); };
      ctx.action('projector-on', go);
      ctx.action('bring-cake', go);
    },
    enter: function (ctx) {
      S = { result: null, due: false, key: null, started: false, seq: [], land: landscape() };
      R.note.hidden = true;
      R.tape.hidden = true;
      R.rig.classList.remove('is-down', 'is-spinning');
      BDAY.room.cue('warm');
      if (ctx.reduced) R.rig.classList.add('is-down');   // the arm is already down; the platter never turns
      var at = function (ms, fn) { S.seq.push(ctx.at(ms, fn)); };
      at(600, function () { R.rig.classList.add('is-down', 'is-spinning'); });
      at(1200, function () { BDAY.sfx.play('crackle'); });
      at(2000, function () { start(ctx); });
      at(2400, function () { S.due = true; note(ctx); });
      at(4600, function () { tape(ctx); });
      /* "Play music" up top after a refusal, or a song that fails late: the line follows */
      ctx.on(BDAY, 'audio', function () { if (S.key) setNote(currentKey()); });
    },
    /* rotation mid-sequence: jump to the end state (SPEC 2.0); the layout itself is all CSS */
    resize: function (ctx) {
      var land = landscape();
      if (land === S.land) return;
      S.land = land;
      if (ctx.phase() !== 'spinning') return;
      R.rig.classList.add('is-down', 'is-spinning');
      start(ctx);
      S.due = true;
      note(ctx);
      tape(ctx);
    },
    reset: function () {
      S = { result: null, due: false, key: null, started: false, seq: [], land: landscape() };
      R.rig.classList.remove('is-down', 'is-spinning');
      R.note.hidden = true;
      R.tape.hidden = true;
    },
    /* deep links: the record left playing, so the chrome shows the music toggle */
    prepare: function () {
      R.rig.classList.add('is-down', 'is-spinning');
      BDAY.audio.start(0);
    }
  });
})(window.BDAY = window.BDAY || {});
