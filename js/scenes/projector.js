/* js/scenes/projector.js · scene 3 `projector`: their photos, projected whole on the wall (SPEC 2.3, 5.3, 7.3)
   Stage root: the wall with a title frame (STARRING, her portrait, her name) and two photo frames that take
   each photo's own ratio (clamped 9:16 to 21:9, contain, static keystone, vignette and 3 % sepia), the beam
   (opacity only) and the projector. UI root: caption, counter, Next photo / Back / Skip / Bring out the cake.
   Every frame is centred on one optical axis and the projector never moves: a shorter frame, a longer beam. */
(function (BDAY) {
  'use strict';
  var MIN_R = 9 / 16, MAX_R = 21 / 9, TITLE_R = 4 / 3, STEP = 'proj-caption--step';
  var LENS_Y = 9 / 80, LENS_W = 21 / 160; /* where the beam leaves the projector art (viewBox 160 × 80) */
  var wall, title, star, portrait, nameEl, slots = [], hit, beam, machine, lens;
  var cap, counter, row, next, cake, back, skip;
  var k = 0, shown = null, changing = false, keepId = 0, capTok = 0, settled = false;
  var geo = null, fit = {}, dust = [], dustW = -1;

  function U() { return BDAY.util; }
  /* lines read as one announcement: a full stop between them, unless a line already ends a sentence */
  function spoken(parts) {
    return parts.map(function (s) { return String(s || '').trim(); }).filter(Boolean).map(function (s, i, all) {
      return i < all.length - 1 && !/[.!?\u2026:;]["'\u2019\u201D)]*$/.test(s) ? s + '.' : s;
    }).join(' ');
  }
  function count() { return BDAY.photos.count(); }
  function controls() { return [next, cake, back, skip]; }
  function clampR(r) { return r > 0 && isFinite(r) ? Math.min(MAX_R, Math.max(MIN_R, r)) : 16 / 9; }
  function noop() {}
  function state() { BDAY.state.photos = { usable: count(), index: k }; }

  /* an opacity fade from wherever the element is now (WAAPI, design ms, paused with the tab) */
  function fade(el, to, ms, delay) {
    if (!el) return Promise.resolve();
    var from = 0;
    try { from = parseFloat(getComputedStyle(el).opacity); } catch (e) { from = 0; }
    if (!isFinite(from)) from = 0;
    if (el.getAnimations) el.getAnimations().forEach(function (a) { a.cancel(); });
    el.style.opacity = String(to);
    if (!(ms > 0) || Math.abs(from - to) < 0.01) return Promise.resolve();
    return U().animate(el, [{ opacity: from }, { opacity: to }],
      { ms: ms, delay: delay || 0, fill: 'backwards', reduced: 'run', easing: U().EASE.out });
  }
  function cut(el, to) { fade(el, to, 0); }
  /* the beam and the lens glow always move together */
  function light(to, ms) { [beam].concat(lens).forEach(function (n) { fade(n, to, ms); }); }
  /* only the frame on the wall is in the accessibility tree; the faded ones are not read out */
  function expose(f) {
    [title].concat(slots.map(function (s) { return s.el; })).forEach(function (n) {
      if (n === f) n.removeAttribute('aria-hidden'); else n.setAttribute('aria-hidden', 'true');
    });
  }
  function slotFor(f) {
    for (var i = 0; i < slots.length; i++) if (slots[i].el === f) return slots[i];
    return { ratio: TITLE_R };
  }

  /* the caption under photo i: its own text, or (only with ?preview) the hint that captions exist */
  function captionOf(e) {
    if (!e) return '';
    if (e.caption) return e.caption;
    return BDAY.params.preview ? (BDAY.t('projector.captionHint') || '') : '';
  }
  function captionTexts() {
    var out = [];
    (BDAY.cfg.photos || []).forEach(function (p) {
      var s = captionOf(p);
      if (s && out.indexOf(s) < 0) out.push(s);
    });
    return out;
  }
  function lines(el) {
    var cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight);
    if (!(lh > 0)) lh = parseFloat(cs.fontSize) * 1.22;
    return Math.round(el.getBoundingClientRect().height / lh);
  }

  /* ---- the controls sit on a grid whose tracks are fixed for the whole visit, so the tape keeps its exact place
     on every slide (Back and Skip keep their room while hidden): a second tap where Next photo was always lands
     on Next photo or Bring out the cake, never on Back or Skip. Two modes:
     'row'    the tape centred, Back (and Skip) in one line to its right, when they fit there (desktop);
     'under'  the tape alone and centred, Back and Skip on the line under it (phones). ---- */
  function plan(r, ctl, many) {
    var keys = ['next', 'cake', 'back', 'skip'], w = {}, h = {};
    r.className = 'proj-row proj-row--measure';
    r.removeAttribute('style');
    keys.forEach(function (k) {
      keys.forEach(function (j) { if (j === k) ctl[j].removeAttribute('hidden'); else ctl[j].setAttribute('hidden', ''); });
      /* the used width with its fraction (offsetWidth rounds down a half pixel, and a track that much too narrow
         wraps "Bring out the cake" onto two lines); the tapes are rotated, so not the bounding box */
      w[k] = Math.max(ctl[k].offsetWidth, parseFloat(getComputedStyle(ctl[k]).width) || 0);
      h[k] = ctl[k].offsetHeight;
    });
    var cs = getComputedStyle(r), gx = parseFloat(cs.columnGap) || 16, gy = parseFloat(cs.rowGap) || 8;
    var avail = r.clientWidth, m = Math.min(avail - 2 * gx, Math.ceil(Math.max(w.next, w.cake)) + 1), side = (avail - m) / 2 - gx;
    var sk = many ? w.skip : 0, mode, rows;
    if (side >= w.back + (sk ? gx + sk : 0)) { mode = 'row'; rows = [Math.max(h.next, h.cake, h.back, sk ? h.skip : 0)]; }
    else {
      mode = 'under';
      rows = [Math.max(h.next, h.cake), !sk ? h.back : w.back + gx + sk <= avail ? Math.max(h.back, h.skip) : h.back + gy + h.skip];
    }
    return { mode: mode, cols: '1fr ' + Math.ceil(m) + 'px 1fr', rows: rows.map(function (v) { return Math.ceil(v) + 'px'; }).join(' ') };
  }
  function grid(r, g) {
    r.className = 'proj-row proj-row--' + g.mode;
    r.style.setProperty('--proj-cols', g.cols);
    r.style.setProperty('--proj-rows', g.rows);
  }

  /* ---- layout: plan the control grid and measure the dock's tallest state in a hidden clone, then fit the wall
     above it ---- */
  function measure(ctx) {
    var c = ctx.dock.cloneNode(true), out = { h: 0, top: 0, left: 0, width: 0, grid: null };
    Array.prototype.forEach.call(c.querySelectorAll('[data-action]'), function (n) { n.removeAttribute('data-action'); });
    c.setAttribute('aria-hidden', 'true');
    c.setAttribute('inert', '');
    c.style.visibility = 'hidden';
    ctx.ui.appendChild(c);
    try {
      var cc = c.querySelector('.proj-caption'), cn = c.querySelector('.counter'), r = c.querySelector('.proj-row');
      var ctl = { next: c.querySelector('.proj-next'), cake: c.querySelector('.proj-cake'), back: c.querySelector('.proj-back'),
        skip: c.querySelector('.proj-skip') };
      var tallest = '', th = 0;
      out.grid = plan(r, ctl, count() >= 4);
      grid(r, out.grid);
      Object.keys(ctl).forEach(function (k) { ctl[k].removeAttribute('hidden'); });
      fit = {};
      cc.removeAttribute('hidden');
      captionTexts().forEach(function (s) {
        cc.textContent = s;
        cc.classList.remove(STEP);
        fit[s] = lines(cc) > 3;
        cc.classList.toggle(STEP, fit[s]);
        var h = cc.getBoundingClientRect().height;
        if (h > th) { th = h; tallest = s; }
      });
      if (tallest) { cc.textContent = tallest; cc.classList.toggle(STEP, fit[tallest]); } else cc.setAttribute('hidden', '');
      if (BDAY.ui.fill(cn, 'projector.counter', { n: 12, total: 12 }, { n: 'b' })) cn.removeAttribute('hidden');
      /* the grid's tracks are fixed, so this is the dock's tallest state whichever controls are showing */
      var d = c.getBoundingClientRect();
      out.h = d.height; out.top = d.top; out.left = d.left; out.width = d.width;
    } catch (err) { U().fault('scene:projector', err); }
    ctx.ui.removeChild(c);
    return out;
  }
  function layout(ctx) {
    var W = window.innerWidth || 390, H = window.innerHeight || 844, m = measure(ctx), gap = W >= 600 ? 24 : 16;
    if (m.grid) grid(row, m.grid);
    var side = m.width > 0 && m.left > W * 0.45; /* landscape phones: the dock is a right-hand column */
    wall.style.setProperty('--proj-dock', side ? 'calc(var(--sp-3) + env(safe-area-inset-bottom))' : Math.round(H - m.top + gap) + 'px');
    if (side) wall.style.setProperty('--proj-side', Math.round(W - m.left + gap) + 'px');
    else wall.style.removeProperty('--proj-side');
    var r = wall.getBoundingClientRect(), Ww = Math.max(120, r.width), Hw = Math.max(160, r.height);
    var beamLen = Math.round(U().clamp(Hw * 0.18, 56, 120)), mw = Math.round(U().clamp(Math.min(W * 0.27, Hw * 0.28), 72, 156)), mh = mw / 2;
    var maxW = W >= 1024 ? Math.min(Ww, 960, W * 0.7) : Ww;
    var below = mh * (1 - LENS_Y), maxH = Math.min(Hw - beamLen - below, H * (W < 600 ? 0.48 : 0.6));
    var hmax = 0;
    [TITLE_R].concat(BDAY.photos.list().map(function (e) { return clampR(e.ratio); })).forEach(function (q) {
      hmax = Math.max(hmax, Math.min(maxW / q, maxH));
    });
    /* the optical centre is fixed: the tallest frame leaves beamLen of beam; a shorter one, a longer beam */
    var top0 = Math.max(0, (Hw - hmax - beamLen - below) / 2), cy = top0 + hmax / 2, lensY = top0 + hmax + beamLen;
    geo = { Ww: Ww, Hw: Hw, left: r.left, top: r.top, maxW: maxW, cy: cy, lensY: lensY, mw: mw, mh: mh,
      hcap: Math.min(maxH, 2 * cy, 2 * (lensY - 56 - cy)) };
    machine.style.width = mw + 'px';
    machine.style.top = Math.round(lensY - mh * LENS_Y) + 'px';
  }
  function box(q) {
    var h = Math.min(geo.maxW / q, geo.hcap), w = h * q;
    return { w: w, h: h, x: (geo.Ww - w) / 2, y: geo.cy - h / 2 };
  }
  /* her name on the title card: names of several words wrap at the spaces (balanced); a single word too long for
     the card steps its size down to fit (never below --step-0) before it would ever break inside the word */
  function fitName() {
    if (!nameEl || nameEl.hasAttribute('hidden')) return;
    var n = nameEl.style, cs = getComputedStyle(title);
    n.fontSize = '';
    var room = title.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    n.overflowWrap = 'normal';
    n.width = 'min-content';
    var word = nameEl.scrollWidth, fs = parseFloat(getComputedStyle(nameEl).fontSize);
    n.overflowWrap = n.width = '';
    if (room > 0 && word > room && fs > 0) n.fontSize = 'max(var(--step-0), ' + Math.floor(fs * room / word * 10) / 10 + 'px)';
  }
  /* put frame f (ratio q) on the optical centre; the beam (frame edge to lens), the tap target and the dust follow */
  function place(f, q) {
    if (!geo || !f) return;
    var b = box(q), lensW = geo.mw * LENS_W, pad = b.w * 0.006;
    [f, hit].forEach(function (n) {
      n.style.left = b.x.toFixed(1) + 'px';
      n.style.top = b.y.toFixed(1) + 'px';
      n.style.width = b.w.toFixed(1) + 'px';
      n.style.height = b.h.toFixed(1) + 'px';
    });
    beam.style.clipPath = 'polygon(' + (b.x - pad).toFixed(1) + 'px 0, ' + (b.x + b.w + pad).toFixed(1) + 'px 0, ' +
      (geo.Ww / 2 + lensW / 2).toFixed(1) + 'px 100%, ' + (geo.Ww / 2 - lensW / 2).toFixed(1) + 'px 100%)';
    geo.w = b.w;
    geo.bottom = b.y + b.h;
    geo.L = geo.lensY - geo.bottom;
    beam.style.top = (geo.bottom - 3).toFixed(1) + 'px';
    beam.style.height = (geo.L + 3).toFixed(1) + 'px';
    if (f === title) fitName();
  }

  /* ---- dust: about 20 motes inside the beam's trapezoid (none on the low tier or under reduced motion) ---- */
  function stopDust() { dust.forEach(function (h) { h.stop(); }); dust = []; dustW = -1; }
  function startDust(ctx) {
    stopDust();
    if (!geo || !geo.w || ctx.reduced || !BDAY.perf.allows('dust')) return;
    var L = geo.L, w = geo.w, lens = geo.mw * LENS_W, cx = geo.left + geo.Ww / 2, y0 = geo.top + geo.bottom;
    var at = function (f) { return w - (w - lens) * f; };
    dust = [BDAY.fx.dust({ rect: { x: cx - at(0.45) / 2, y: y0 + 2, w: at(0.45), h: L * 0.45 - 2 }, count: 12 }),
      BDAY.fx.dust({ rect: { x: cx - at(0.85) / 2, y: y0 + L * 0.45, w: at(0.85), h: L * 0.4 }, count: 8 })];
    dustW = w + L;
  }

  /* ---- slots: two photo frames, one shown and one decoding the next slide ahead (3 <img> at most) ---- */
  function slotOf(src) {
    for (var i = 0; i < slots.length; i++) if (slots[i].src === src) return slots[i];
    for (var j = 0; j < slots.length; j++) if (slots[j].el !== shown) return slots[j];
    return slots[0];
  }
  function assign(ctx, s, e) {
    if (s.src !== e.src) {
      s.src = e.src;
      s.img.src = e.src;
    }
    s.ratio = clampR(e.ratio);
    var dec = s.img.decode ? s.img.decode().then(noop, noop) : Promise.resolve();
    return Promise.race([dec, ctx.wait(400)]);
  }
  function prefetch(ctx) {
    if (!settled || changing || k >= count()) return;
    BDAY.photos.get(k).then(function (e) {
      if (!e || changing || !ctx.isCurrent()) return;
      var s = slotOf(e.src);
      if (s.el !== shown) assign(ctx, s, e);
    });
  }

  /* ---- controls, counter, caption ---- */
  function sync(ctx, entering) {
    var N = count(), last = k >= N, a = document.activeElement, primary = last ? cake : next;
    var want = [!last, last, k >= 1, N >= 4 && k >= 1 && k < N];
    controls().forEach(function (b, i) {
      if (want[i]) { if (b.hasAttribute('hidden')) BDAY.ui.show(b); } else b.setAttribute('hidden', '');
    });
    var lost = !a || a === document.body || a === ctx.ui || (a.closest && a.closest('[hidden]'));
    if (entering || lost || a === next || a === cake) BDAY.ui.show(primary, { focus: true });
  }
  function counterFor(N) {
    if (k === 0) { counter.setAttribute('hidden', ''); return ''; }
    if (!BDAY.ui.fill(counter, 'projector.counter', { n: k, total: N }, { n: 'b' })) return '';
    if (counter.hasAttribute('hidden')) BDAY.ui.show(counter, { rise: false });
    return counter.textContent;
  }
  function hideCaption() {
    var my = ++capTok;
    if (cap.hasAttribute('hidden')) return;
    fade(cap, 0, 100).then(function () { if (my === capTok) cap.setAttribute('hidden', ''); });
  }
  function showCaption(s) {
    capTok++;
    if (cap.getAnimations) cap.getAnimations().forEach(function (a) { a.cancel(); });
    cap.style.opacity = '';
    cap.setAttribute('hidden', '');
    if (!s) return;
    cap.textContent = s;
    cap.classList.remove(STEP);
    BDAY.ui.show(cap);
    if (fit[s] === undefined) fit[s] = lines(cap) > 3;
    cap.classList.toggle(STEP, fit[s]);
  }

  /* ---- one slide change: 450 ms busy, kachunk, a 150 ms dark frame (beam at 60 %), swap, 250 ms fade-up,
     the caption 200 ms later. Reduced motion: a 200 ms crossfade, no dark frame. A photo still loading holds
     the dark frame for up to 3 s (BDAY.photos.get); one that fails is dropped and the counter shows the rest. ---- */
  function load(ctx, to) {
    if (to <= 0) return Promise.resolve({ to: 0 });
    return BDAY.photos.get(to - 1).then(function (e) {
      if (!ctx.isCurrent()) return null;
      if (!e) return load(ctx, Math.min(to, count()));
      var s = slotOf(e.src);
      return assign(ctx, s, e).then(function () { return ctx.isCurrent() ? { to: to, slot: s, e: e } : null; });
    });
  }
  function go(ctx, d) {
    var to = k + d;
    if (changing || to < 0 || to > count()) return;
    changing = true;
    var rd = ctx.reduced, old = shown, t0 = BDAY.clock.now();
    BDAY.ui.busy(controls(), 450);
    BDAY.sfx.play('kachunk');
    if (!rd) { fade(old, 0, 60); light(0.6, 60); }
    hideCaption();
    keepId = ctx.every(300, function () { BDAY.ui.busy(controls(), 450); });
    load(ctx, to).then(function (res) {
      ctx.cancel(keepId);
      if (!res || !ctx.isCurrent()) return;
      ctx.after(rd ? 0 : Math.max(0, 150 - (BDAY.clock.now() - t0)), function () { swap(ctx, res, old); });
    }, function (err) { ctx.cancel(keepId); changing = false; U().fault('scene:projector', err); });
  }
  function swap(ctx, res, old) {
    var rd = ctx.reduced, N = count(), f = res.to ? res.slot.el : title;
    k = res.to;
    place(f, res.to ? res.slot.ratio : TITLE_R);
    if (res.to) res.slot.img.alt = res.e.caption || BDAY.t('projector.photoAlt', { n: k, total: N }) || '';
    if (old && old !== f) fade(old, 0, rd ? 200 : 0);
    fade(f, 1, rd ? 200 : 250);
    if (!rd) light(1, 250);
    shown = f;
    expose(f);
    ctx.phase('slide-' + k);
    state();
    /* the counter is seen ("Photo 1 / 2") but spoken in the alt wording ("Photo 1 of 2"), then the caption */
    var said = counterFor(N), s = k ? captionOf(res.e) : '';
    ctx.after(200, function () { showCaption(s); });
    sync(ctx, false);
    if (k) said = BDAY.t('projector.photoAlt', { n: k, total: N }) || said;
    else said = [BDAY.t('projector.starring'), BDAY.cfg.name].filter(Boolean).join(' ');
    BDAY.ui.say(spoken([said, s]));
    if (Math.abs(geo.w + geo.L - dustW) > 2 && dust.length) startDust(ctx);
    changing = false;
    prefetch(ctx);
  }

  /* ---- art: a carousel slide projector seen from behind (viewBox 160 × 80; the lens at 80,9 is where
     the beam leaves). Literal colours are its metal and plastic; the light comes from the tokens. ---- */
  function machineArt() {
    var ticks = '';
    for (var i = 0; i < 40; i++) {
      var a = i / 40 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      ticks += 'M' + (80 + 33 * c).toFixed(1) + ' ' + (31 + 5.6 * s).toFixed(1) + 'L' + (80 + 47.5 * c).toFixed(1) + ' ' + (31 + 8 * s).toFixed(1);
    }
    return '<defs><radialGradient id="proj-lens-glow"><stop offset="0" class="proj-s-core"/><stop offset=".2" class="proj-s-hot"/>' +
      '<stop offset=".55" class="proj-s-warm"/><stop offset="1" class="proj-s-off"/></radialGradient>' +
      '<linearGradient id="proj-back" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f2337"/><stop offset="1" stop-color="#101221"/></linearGradient>' +
      '<linearGradient id="proj-top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c3049"/><stop offset="1" stop-color="#20243a"/></linearGradient></defs>' +
      '<g class="proj-lens"><circle cx="80" cy="10" r="34" fill="url(#proj-lens-glow)"/></g>' +
      '<rect x="69" y="7" width="22" height="17" rx="3" fill="#191c2e" stroke="#363b55" stroke-width=".9"/>' +
      '<path d="M69.5 13.5 H90.5" stroke="#2b2f46" stroke-width="1.6"/>' +
      '<g class="proj-lens"><ellipse cx="80" cy="9" rx="10.5" ry="3.4" class="proj-glass"/></g>' +
      '<path d="M34 22 H126 L148 40 H12 Z" fill="url(#proj-top)" stroke="#3b4163" stroke-width=".8" stroke-linejoin="round"/>' +
      '<path d="M35 22.7 H125" class="proj-rim" stroke-width="1.4" stroke-linecap="round"/>' +
      '<ellipse cx="80" cy="31" rx="50" ry="8.6" fill="#0f1122" stroke="#30354f" stroke-width="1"/>' +
      '<path d="' + ticks + '" stroke="#3a405d" stroke-width=".7"/>' +
      '<ellipse cx="80" cy="31" rx="31" ry="5.2" fill="#181b2e" stroke="#2c3048" stroke-width=".8"/>' +
      '<ellipse cx="80" cy="31" rx="6" ry="1.9" fill="#363c58"/>' +
      '<path d="M12 40 H148 V68 Q148 72 144 72 H16 Q12 72 12 68 Z" fill="url(#proj-back)" stroke="#353b58" stroke-width=".8"/>' +
      '<path d="M12.5 40.6 H147.5" stroke="#454c70" stroke-width="1"/>' +
      '<path d="M22 52 H48 M22 56.5 H48 M22 61 H48" stroke="#2a2e46" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="119" cy="59" r="4" fill="#23273b" stroke="#3a4060" stroke-width=".8"/>' +
      '<circle cx="135" cy="50" r="2.1" class="proj-pilot"/>' +
      '<path d="M22 72 h14 v3 h-14 Z M124 72 h14 v3 h-14 Z" fill="#0b0d19"/>';
  }

  function quiet() {
    stopDust();
    [title, beam].concat(lens, slots.map(function (s) { return s.el; })).forEach(function (n) { cut(n, 0); });
    controls().concat([cap, counter]).forEach(function (n) { n.setAttribute('hidden', ''); });
    expose(null);
  }

  BDAY.scene('projector', {
    phases: ['slide-0'],
    entry: { action: 'projector-on', label: 'record.projectorOn', via: 'dip' },
    keys: { next: 'next-photo', prev: 'prev-photo' },
    available: function () { return BDAY.photos.count() > 0; },
    mount: function (root, ctx) {
      var el = U().el, S = U().svg, ui = BDAY.ui;
      star = el('p', { class: 'label proj-star' });
      nameEl = el('p', { class: 'proj-name' });
      portrait = el('img', { class: 'proj-portrait', alt: '', decoding: 'async', hidden: true });
      /* without a portrait (none set, or it failed) her name is the card's only picture, a size up */
      title = el('div', { class: 'proj-frame proj-frame--title proj-frame--bare' }, star, portrait, nameEl);
      if (!ui.text(star, 'projector.starring')) star.setAttribute('hidden', '');
      if (BDAY.cfg.name) nameEl.textContent = BDAY.cfg.name; else nameEl.setAttribute('hidden', '');
      BDAY.photos.portrait().then(function (e) {
        if (!e) return;
        portrait.alt = BDAY.t('projector.portraitAlt') || '';
        portrait.src = e.src;
        portrait.removeAttribute('hidden');
        title.classList.remove('proj-frame--bare');
        if (geo) fitName();
      });
      slots = [0, 1].map(function () {
        var img = el('img', { class: 'proj-photo', alt: '', decoding: 'async' });
        return { el: el('div', { class: 'proj-frame' }, img), img: img, src: '', ratio: 16 / 9 };
      });
      hit = el('div', { class: 'proj-hit', 'aria-hidden': 'true' });
      beam = el('div', { class: 'proj-beam', 'aria-hidden': 'true' });
      machine = S('svg', { class: 'proj-machine', viewBox: '0 0 160 80', 'aria-hidden': 'true', focusable: 'false' });
      machine.innerHTML = machineArt();
      lens = Array.prototype.slice.call(machine.querySelectorAll('.proj-lens'));
      wall = el('div', { class: 'proj-wall' }, beam, title, slots[0].el, slots[1].el, hit, machine);
      root.appendChild(wall);

      cap = el('p', { class: 'caption proj-caption', hidden: true });
      counter = el('p', { class: 'counter proj-counter', hidden: true });
      next = ui.tape('projector.next', 'next-photo');
      cake = ui.tape('projector.bringCake', 'bring-cake');
      back = ui.ghost('projector.back', 'prev-photo');
      skip = ui.ghost('projector.skip', 'skip-photos');
      [[next, 'proj-next'], [cake, 'proj-cake'], [back, 'proj-back'], [skip, 'proj-skip']].forEach(function (p) { p[0].classList.add(p[1]); });
      /* DOM order is reading and Tab order: the tape, then Back, then Skip */
      row = el('div', { class: 'proj-row' }, next, cake, el('div', { class: 'proj-aside' }, back, skip));
      [cap, counter, row].forEach(function (n) { ctx.dock.appendChild(n); });

      /* the projection is a gesture surface only: swipe left / right or tap, each ending in the tape's own click
         (ui.swipe captures the pointer, so a drag past a narrow frame still ends, and swallows the click a mouse
         swipe leaves behind); a press on the projection never takes focus off the tape */
      ui.swipe(hit, { min: 48, onLeft: function () { ui.trigger('next-photo'); }, onRight: function () { ui.trigger('prev-photo'); } });
      ctx.listen(hit, 'click', function () { if (ctx.isCurrent()) ui.trigger('next-photo'); });
      ctx.listen(hit, 'mousedown', function (e) { e.preventDefault(); });
      ui.onAction('projector-on', function () { BDAY.sfx.play('kachunk'); });
      ctx.action('next-photo', function () { go(ctx, 1); });
      ctx.action('prev-photo', function () { go(ctx, -1); });
      ctx.action('bring-cake', function () { ctx.next(); });
      ctx.action('skip-photos', function () { ctx.next(); });
      BDAY.photos.ready.then(function () { settled = true; });
      state();
    },
    enter: function (ctx) {
      var rd = ctx.reduced;
      k = 0; changing = false; shown = title;
      if (ctx.entry.trigger !== 'projector-on') BDAY.sfx.play('kachunk');
      BDAY.room.cue('house');
      quiet();
      layout(ctx);
      place(title, TITLE_R);
      expose(title);
      state();
      ctx.on(BDAY, 'fonts:late', function () { layout(ctx); place(shown, shown === title ? TITLE_R : slotFor(shown).ratio); });
      ctx.on(BDAY, 'reduced', function (d) { if (d && d.on) stopDust(); });
      ctx.at(600, function () { light(1, rd ? 200 : 400); });
      ctx.at(1000, function () {
        fade(title, 1, rd ? 200 : 400);
        BDAY.ui.say([BDAY.t('projector.starring'), BDAY.cfg.name].filter(Boolean).join(' '));
        startDust(ctx);
      });
      ctx.at(1200, function () { sync(ctx, true); prefetch(ctx); });
    },
    exit: function () { stopDust(); changing = false; },
    resize: function (ctx) {
      if (!geo) return;
      layout(ctx);
      place(shown, shown === title ? TITLE_R : slotFor(shown).ratio);
      if (dust.length) startDust(ctx);
    },
    reset: function () {
      k = 0; changing = false; shown = null; geo = null;
      quiet();
      slots.forEach(function (s) { s.img.removeAttribute('src'); s.src = ''; s.img.alt = ''; });
      state();
    }
  });
})(window.BDAY = window.BDAY || {});
