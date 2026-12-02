/* js/scenes/card.js · scene 6 `card`: his cue cards (SPEC 2.6, 7.6). Package cue-cards-and-letter.
   Every card is rendered once at mount and stacked in the follow spot. Next drops the top card
   onto the pile on the floor, Back lifts it again; the words fit their card (step-3, then
   .is-dense, .is-denser, then an inner scroll) and are never cut. The cards never move by themselves. */
(function (BDAY) {
  'use strict';
  var DEF, C = null, deck = null, cards = [], timers = [], counter, next, back, off, read, k = 0, fitKey = '';
  var RECEDED = 0.96;                                    // the table shot's receded scale (SPEC 2.6 step 1)

  function U() { return BDAY.util; }
  function total() { return cards.length; }
  function vars(n) { return { n: n, total: total() }; }
  /* cancel an element's own WAAPI animations (the rise, the exit fade) */
  function still(el) {
    if (!el || typeof el.getAnimations !== 'function') return;
    try { el.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) { /* ignore */ }
  }
  function focusTo(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* ignore */ } }
  }
  /* hide a control at once; if it held focus, its heir takes it (focus never lands on <body>) */
  function conceal(el, heir) {
    if (!el || el.hidden) return;
    if (heir && !heir.hidden && el.contains(document.activeElement)) focusTo(heir);
    el.hidden = true;
  }
  /* change card positions with no transition (enter, reset) */
  function instant(fn) {
    deck.classList.remove('card-at-end');
    deck.classList.add('card-instant');
    fn();
    void deck.offsetWidth;
    deck.classList.remove('card-instant');
  }

  /* ---- the stack: top, two cards beneath (4 px lower each), the rest, and the pile of the last 3 ---- */
  function layout(kk) {
    cards.forEach(function (c, i) {
      var d = kk - (i + 1), pos;
      if (d > 0) pos = d <= 3 ? 'pile-' + d : 'gone';
      else if (d === 0) pos = 'top';
      else pos = d === -1 ? 'under' : d === -2 ? 'under2' : 'deep';
      c.setAttribute('data-pos', pos);
      /* only the top card is there for her: the rest are hidden and inert, and a card that scrolls
         beneath it is never a tab stop (Chrome makes a scroller focusable unless told otherwise) */
      var scroll = c.classList.contains('card-scroll');
      if (pos === 'top') {
        c.removeAttribute('aria-hidden');
        c.removeAttribute('inert');
        if (scroll) c.setAttribute('tabindex', '0'); else c.removeAttribute('tabindex');
      } else {
        c.setAttribute('aria-hidden', 'true');
        c.setAttribute('inert', '');
        if (scroll) c.setAttribute('tabindex', '-1'); else c.removeAttribute('tabindex');
      }
    });
  }

  /* ---- fit: step-3 → .is-dense (step-2) → .is-denser (step-1) → scroll inside; never a cut word ---- */
  function wide(c) {
    for (var i = 0; i < c.children.length; i++) {
      var p = c.children[i];
      if (p.scrollWidth > p.clientWidth + 1) return true;   // a word wider than a line (measured unbroken)
    }
    return false;
  }
  function overflows(c, words) { return c.scrollHeight > c.clientHeight + 1 || (!!words && wide(c)); }
  /* the top and bottom of her name once the table shot has finished receding (it scales about its origin) */
  function signSpan() {
    var s = BDAY.sign && typeof BDAY.sign.box === 'function' ? BDAY.sign.box() : null, shot = C && C.shot('table');
    if (!s || !(s.height > 0) || !shot || !shot.getClientRects().length) return null;
    var cs = window.getComputedStyle(shot), m = /^matrix\(\s*([-\d.e]+)/.exec(cs.transform || ''), now = m ? parseFloat(m[1]) : 1;
    var oy = shot.offsetTop + (parseFloat(String(cs.transformOrigin).split(' ')[1]) || 0);
    var k = (shot.classList.contains('is-receded') ? RECEDED : now) / (now || 1);
    return { top: oy + (s.top - oy) * k, bottom: oy + (s.bottom - oy) * k, width: (s.width || 0) * k };
  }
  /* the tallest card's natural height, every card at one lettering step (cls) or at step-3 */
  function tallest(cls) {
    var t = 0;
    if (cls) cards.forEach(function (c) { c.classList.add(cls); });      // write all, then read: one layout
    cards.forEach(function (c) { t = Math.max(t, c.offsetHeight); });
    if (cls) cards.forEach(function (c) { c.classList.remove(cls); });
    return t;
  }
  /* where the deck stands: below her name when every card fits there at full size (the 2.6 phone frame).
     On a desktop (the 2.6 desktop frame: "the receded sign glows above it") a card too tall for that room
     gets shorter instead and its longest cards step their lettering down (fit()), with a slimmer margin
     when even step-1 needs it; only when nothing fits does the deck stand in front of the sign, and there
     the card is widened to hide her whole name (its glow shows around it), never just the middle letters.
     Runs inside fit(), with the cards at step-3 and in the measure mode. */
  function stage() {
    deck.classList.remove('card-below', 'card-low', 'card-cover');
    ['--card-top', '--card-h', '--card-gap', '--card-raise', '--card-cover-w'].forEach(function (p) { deck.style.removeProperty(p); });
    var sp = signSpan(), y = sp && sp.bottom;
    if (y == null) return;
    var vw = window.innerWidth, vh = window.innerHeight, top = deck.offsetTop;
    var desk = vw >= 760 && !(vw > vh && vh <= 500);    // not a landscape phone (its dock is a column)
    /* the desktop dock (176 px) grows by a row at the last card: the card keeps clear of its counter */
    var gap = desk ? Math.round(U().clamp(vh * 0.03, 16, 24)) : 0, bottom = top + deck.offsetHeight - gap;
    var from = Math.ceil(y + U().clamp(vh * 0.018, 10, 18)), avail = bottom - from;
    if (from <= top) return;                             // her name already clears the deck
    cards.forEach(function (c) { c.style.minHeight = '0px'; c.style.maxHeight = 'none'; });
    var w = cards[0].offsetWidth, need = tallest('');
    /* the card's own height (46 dvh, at most 400 px), never less than its words or a 5:3 card */
    var h = Math.floor(Math.max(Math.min(vh * 0.46, 400, avail), need, w * 0.6));
    if (h > avail && desk && avail >= Math.max(w * 0.4, 200)) {
      if (tallest('is-denser') <= avail) h = Math.floor(avail);
      else {
        deck.classList.add('card-low');
        if (tallest('is-denser') <= avail) h = Math.floor(avail); else deck.classList.remove('card-low');
      }
    }
    if (h > avail && desk && sp.width > 0) {
      deck.classList.add('card-cover');
      deck.style.setProperty('--card-cover-w', Math.ceil(sp.width + 2 * U().clamp(vw * 0.025, 24, 40)) + 'px');
    }
    cards.forEach(function (c) { c.style.minHeight = ''; c.style.maxHeight = ''; });
    if (h > avail) return;
    deck.classList.add('card-below');
    deck.style.setProperty('--card-top', from + 'px');
    deck.style.setProperty('--card-h', h + 'px');
    if (gap) deck.style.setProperty('--card-gap', gap + 'px');
  }
  /* in front of the sign, the card covers her name from its top: no half letters peek above the card */
  function raise(h) {
    var sp = deck.classList.contains('card-below') ? null : signSpan();
    if (!sp) return;
    var room = (deck.offsetHeight - h) / 2, want = sp.top - U().clamp(window.innerHeight * 0.012, 6, 12);
    var up = Math.min(deck.offsetTop + room - want, room);   // never above the deck's own top
    if (up >= 1) deck.style.setProperty('--card-raise', Math.round(up * 2) + 'px');   // the centred card moves up by half
  }
  function fit(force) {
    if (!deck || !cards.length || !deck.getClientRects().length) return false;  // hidden: fit on the next enter
    var key = window.innerWidth + 'x' + window.innerHeight;
    if (!force && key === fitKey) return false;
    fitKey = key;
    deck.classList.add('card-measure');
    cards.forEach(function (c) { c.classList.remove('is-dense', 'is-denser', 'card-scroll', 'card-breaks'); c.style.minHeight = ''; c.scrollTop = 0; });
    stage();
    var over = cards.filter(function (c) { return overflows(c, true); });
    over.forEach(function (c) { c.classList.add('is-dense'); });
    over = over.filter(function (c) { return overflows(c, true); });
    over.forEach(function (c) { c.classList.remove('is-dense'); c.classList.add('is-denser'); });
    /* a word wider than a line even at step-1 breaks anyway: step that card down by its height alone */
    var breaks = over.filter(wide);
    breaks.forEach(function (c) { c.classList.remove('is-denser'); c.classList.add('card-breaks'); });
    breaks = breaks.filter(function (c) { return overflows(c, false); });
    breaks.forEach(function (c) { c.classList.add('is-dense'); });
    breaks = breaks.filter(function (c) { return overflows(c, false); });
    breaks.forEach(function (c) { c.classList.remove('is-dense'); c.classList.add('is-denser'); });
    deck.classList.remove('card-measure');
    cards.forEach(function (c) { c.classList.remove('card-breaks'); });
    over = over.filter(function (c) { return overflows(c, false); });   // the real rendering, long words may break now
    over.forEach(function (c) { c.classList.add('card-scroll'); });
    /* one card stock: every card as tall as the tallest, so a card beneath never shows its words around the top one */
    var tallest = 0;
    cards.forEach(function (c) { tallest = Math.max(tallest, c.offsetHeight); });
    cards.forEach(function (c) { c.style.minHeight = tallest + 'px'; });
    raise(tallest);
    layout(Math.max(1, k));
    return true;
  }
  /* the follow spot, centred on the deck, wide enough to light the card's corners */
  function placeSpot() {
    var top = cards[Math.max(1, k) - 1];
    if (!top || !top.getClientRects().length) return;
    var r = top.getBoundingClientRect(), w = top.offsetWidth, h = top.offsetHeight, half = Math.sqrt(w * w + h * h) / 2;
    BDAY.room.place({ spot: { x: r.left + r.width / 2, y: r.top + r.height / 2, r: (half + 80) / 0.72 } });
  }
  /* the floor: each card falls until only the top of it peeks up from the bottom edge, its highest
     corner a sliver above it, under the dock's last row; the rest of it lies in the dark below the
     screen, so no fallen card stands behind the counter or the tapes (CSS keeps 70 dvh as the fallback) */
  function floor() {
    if (!deck.getClientRects().length) return;
    var vh = window.innerHeight || document.documentElement.clientHeight, peek = U().clamp(vh * 0.045, 26, 40);
    var mid = deck.offsetTop + cards[0].offsetTop + cards[0].offsetHeight / 2;  // layout boxes: no translate skews them
    cards.forEach(function (c) {
      var deg = (parseFloat(c.style.getPropertyValue('--card-fall-r')) || 0) + (parseFloat(c.style.getPropertyValue('--tilt')) || 0);
      var a = Math.abs(deg) * Math.PI / 180;
      var high = c.offsetHeight / 2 * Math.cos(a) + c.offsetWidth / 2 * Math.sin(a);   // centre to the turned card's highest corner
      c.style.setProperty('--card-fall-y', Math.round(vh - peek + high - mid) + 'px');
    });
  }
  function relayout(force) {
    fit(force);
    floor();
    placeSpot();
  }

  /* ---- the words: counter, controls, live region, phase, state ---- */
  function announce() {
    var lines = BDAY.cfg.cards[k - 1] || [], label = BDAY.t('card.cardLabel', vars(k));
    BDAY.ui.say((label ? label + '\n' : '') + lines.join('\n'));
  }
  function controls(focusPrimary) {
    var last = k >= total();
    deck.classList.toggle('card-at-end', last);
    if (BDAY.ui.fill(counter, 'card.counter', vars(k), { n: 'b' })) BDAY.ui.show(counter);
    if (last) {
      BDAY.ui.show(off, { focus: focusPrimary || next.contains(document.activeElement) });
      BDAY.ui.show(read);
      conceal(next, off);
    } else {
      BDAY.ui.show(next, { focus: focusPrimary || off.contains(document.activeElement) || read.contains(document.activeElement) });
      conceal(off, next);
      conceal(read, next);
    }
    if (k > 1) BDAY.ui.show(back); else conceal(back, last ? off : next);
  }
  function arrive(ctx) {
    ctx.phase('card-' + k);
    BDAY.state.card = { n: k, total: total() };
    announce();
  }

  /* ---- next / back: the top card falls onto the pile, or the pile's top card rises back ---- */
  function go(ctx, d) {
    var n = total(), to = k + d;
    if (k < 1 || to < 1 || to > n) return;
    var i = (d > 0 ? k : to) - 1, moved = cards[i], inDeck = deck.contains(document.activeElement);
    k = to;
    if (d > 0) moved.scrollTop = 0;
    if (timers[i]) ctx.cancel(timers[i]);
    moved.setAttribute('data-move', d > 0 ? 'fall' : 'rise');
    layout(k);
    timers[i] = ctx.after(450, function () { timers[i] = 0; moved.removeAttribute('data-move'); });
    BDAY.sfx.play('flip');
    BDAY.ui.busy([next, back, off, read], 450);
    controls(d > 0 && k === n);                       // arriving at the last card: focus "Turn off the lights"
    arrive(ctx);
    if (inDeck) {
      var top = cards[k - 1];
      focusTo(top.getAttribute('tabindex') === '0' ? top : k === n ? off : next);
    }
    if (d > 0 && k === n && !ctx.reduced && BDAY.sign && typeof BDAY.sign.chaseOnce === 'function') {
      var p = BDAY.sign.chaseOnce();
      if (p && typeof p.then === 'function') p.then(null, function (err) { U().fault('scene:card', err); });
    }
  }

  /* ---- the scene ---- */
  function mount(root, ctx) {
    var el = U().el, list = BDAY.cfg.cards || [], rnd = U().rng(613);
    C = ctx;
    DEF.phases = list.length ? list.map(function (x, i) { return 'card-' + (i + 1); }) : ['card-1'];
    deck = el('div', { class: 'card-deck' });
    list.forEach(function (lines, i) {
      var side = i % 2 ? 1 : -1;                          // alternate: tilts, and falls to the left and right
      var tilt = -side * (0.5 + rnd() * 1.4), fall = side * (8 + rnd() * 6), drift = side * (8 + rnd() * 14);
      var c = el('div', { class: 'cue-card', role: 'group', 'aria-label': BDAY.t('card.cardLabel', { n: i + 1, total: list.length }),
        style: { '--tilt': tilt.toFixed(2) + 'deg', '--card-fall-r': fall.toFixed(2) + 'deg', '--card-fall-x': drift.toFixed(1) + '%' } },
        lines.map(function (l) { return el('p', { text: l }); }));
      cards.push(c);
      timers.push(0);
      deck.appendChild(c);
    });
    root.appendChild(deck);

    counter = el('p', { class: 'counter', hidden: true });
    next = BDAY.ui.tape('card.next', 'next-card');
    off = BDAY.ui.tape('card.lightsOff', 'lights-off');
    back = BDAY.ui.ghost('card.back', 'prev-card');
    read = BDAY.ui.tape('card.readAll', 'read-all', { variant: 'gaffer' });
    ctx.dock.appendChild(counter);
    ctx.dock.appendChild(el('div', { class: 'card-row' }, next, off, back));
    ctx.dock.appendChild(read);                           // read-all itself is letter.js's global action

    ctx.action('next-card', function () { go(ctx, 1); });
    ctx.action('prev-card', function () { go(ctx, -1); });
    ctx.action('lights-off', function () { ctx.next(); });

    /* the card itself: a tap is "next", a swipe left / right is next / back; both end in the button's click
       (ui.swipe swallows the native click that ends a mouse swipe, never trigger()'s own) */
    BDAY.ui.swipe(deck, {
      onLeft: function () { BDAY.ui.trigger('next-card'); },
      onRight: function () { BDAY.ui.trigger('prev-card'); }
    });
    ctx.listen(deck, 'click', function (e) {
      var c = e.target && e.target.closest ? e.target.closest('.cue-card') : null;
      if (c && c.getAttribute('data-pos') === 'top') BDAY.ui.trigger('next-card');
    });
    /* fit again once his hand has loaded (or arrives late) */
    var refit = function () { fitKey = ''; if (ctx.isCurrent()) relayout(true); };
    if (BDAY.fonts && BDAY.fonts.ready && typeof BDAY.fonts.ready.then === 'function') {
      BDAY.fonts.ready.then(function () { try { refit(); } catch (err) { U().fault('scene:card', err); } });
    }
    ctx.listen(BDAY, 'fonts:late', function (d) { if (d && d.family === 'Shantell Sans') refit(); });
    /* ...and whenever her name is rebuilt at a new size (its face lands late, a resize): the deck stands by it */
    var shot = ctx.shot('table'), slot = shot && shot.querySelector('.shot-table__sign');
    if (slot && typeof window.ResizeObserver === 'function') {
      new window.ResizeObserver(function () { try { refit(); } catch (err) { U().fault('scene:card', err); } }).observe(slot);
    }

    layout(1);
    deck.style.opacity = '0';
    BDAY.state.card = { n: 0, total: total() };
  }

  function enter(ctx) {
    k = 1;
    still(deck);
    still(ctx.dock);
    ctx.dock.style.opacity = '';
    deck.style.opacity = '0';                            // card 1 rises into the spot at 0.4 s
    instant(function () {
      cards.forEach(function (c, i) { c.removeAttribute('data-move'); timers[i] = 0; });
      layout(1);
    });
    [counter, next, off, back, read].forEach(function (n) { n.hidden = true; });
    relayout(false);
    BDAY.room.cue('spot');
    if (BDAY.sign && typeof BDAY.sign.glow === 'function') BDAY.sign.glow(0.3);   // one static frame behind the cards
    BDAY.ui.chrome.mode('on');
    BDAY.audio.duck(0.5, 1000);
    BDAY.state.card = { n: 1, total: total() };
    ctx.at(400, function () {
      deck.style.opacity = '';
      U().animate(deck, ctx.reduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, translate: '0 40px' }, { opacity: 1, translate: '0 0' }],
        { ms: ctx.reduced ? 200 : 500, easing: U().EASE.out, fill: 'none', reduced: 'run' });
      arrive(ctx);
    });
    ctx.at(900, function () { controls(true); });
  }

  /* to the curtain: the card and the pile fade out (600 ms); the cut keeps the roots visible meanwhile */
  function exit(ctx) {
    var o = { ms: ctx.reduced ? 200 : 600, easing: U().EASE.out, fill: 'forwards', reduced: 'run' };
    return Promise.all([
      U().animate(deck, [{ opacity: 1 }, { opacity: 0 }], o),
      U().animate(ctx.dock, [{ opacity: 1 }, { opacity: 0 }], o)
    ]);
  }

  /* back to never visited, at once: card 1 on top, the pile cleared */
  function reset(ctx) {
    k = 0;
    still(deck);
    still(ctx.dock);
    ctx.dock.style.opacity = '';
    deck.style.opacity = '0';
    instant(function () {
      cards.forEach(function (c, i) { c.removeAttribute('data-move'); c.scrollTop = 0; timers[i] = 0; });
      layout(1);
    });
    [counter, next, off, back, read].forEach(function (n) { n.hidden = true; });
    BDAY.state.card = { n: 0, total: total() };
  }

  DEF = {
    phases: ['card-1'],                                  // card-1 … card-{total}, filled in at mount
    entry: { action: 'open-card', label: 'peak.openCard', via: 'recede' },
    keys: { next: 'next-card', prev: 'prev-card', space: 'next-card' },
    available: function (cfg) { return !!(cfg && cfg.cards && cfg.cards.length); },
    mount: mount,
    enter: enter,
    exit: exit,
    reset: reset,
    resize: function () { relayout(false); }
  };
  BDAY.scene('card', DEF);
})(window.BDAY = window.BDAY || {});
