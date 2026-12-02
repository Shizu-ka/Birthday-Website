/* js/core/ui.js · BDAY.ui: the action router, trigger, controls, gestures, chrome, panels and the
   overlay frame (SPEC 6.5.8, 6.8). Every gesture and key ends in the button's own click. */
(function (BDAY) {
  'use strict';
  var noop = function () {};
  var handlers = {}, live = null, stage = null, uiLayer = null, chromeEl = null, slateEl = null, hintEl = null;
  var toggleEl = null, toggleLabel = null, overlayEl = null, panelState = null, ovState = null, pendingFocus = null;
  var lastSay = '', lastSayAt = 0;

  function U() { return BDAY.util; }
  function safeCall(fn) {
    if (typeof fn !== 'function') return;
    try { return fn.apply(null, Array.prototype.slice.call(arguments, 1)); } catch (e) { U().fault('core:ui', e); }
  }
  function blocked(el) {
    return !el || el.disabled === true || el.getAttribute('aria-disabled') === 'true' || !!el.closest('[hidden],[inert]');
  }
  function focusEl(el) {
    if (!el) return;
    if (el.closest('[inert]')) { pendingFocus = el; return; }
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) { /* ignore */ } }
  }
  function focusables(root) {
    if (!root) return [];
    return Array.prototype.filter.call(root.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"]), input, select, textarea'),
      function (n) { return !n.disabled && !n.closest('[hidden],[inert]') && n.getClientRects().length > 0; });
  }
  function focusRoot(root) {
    if (!root) return;
    if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
    focusEl(root);
  }
  function refocus(from) {
    var root = from.closest('.scene-ui, .scene, .overlay, .shot, .chrome');
    if (!root) return;
    var f = focusables(root), next = null;
    for (var i = 0; i < f.length; i++) {
      if (from.compareDocumentPosition(f[i]) & 4) { next = f[i]; break; }
    }
    next = next || f[0];
    if (next) focusEl(next); else focusRoot(root.closest('.chrome') ? null : root);
  }
  /* inert with reasons, so a transition and the overlay never undo each other (core-internal) */
  function block(node, reason, on) {
    if (!node) return;
    var list = (node.getAttribute('data-inert-by') || '').split(' ').filter(Boolean), i = list.indexOf(reason);
    if (on && i < 0) list.push(reason);
    if (!on && i >= 0) list.splice(i, 1);
    if (list.length) { node.setAttribute('data-inert-by', list.join(' ')); node.setAttribute('inert', ''); }
    else { node.removeAttribute('data-inert-by'); node.removeAttribute('inert'); }
    if (list.indexOf('overlay') >= 0 || list.indexOf('panel') >= 0) node.setAttribute('aria-hidden', 'true');
    else node.removeAttribute('aria-hidden');
  }
  function blockAll(reason, on) { [stage, uiLayer, chromeEl].forEach(function (n) { block(n, reason, on); }); }

  /* ---- the action router: one click listener on document ---- */
  function onClick(e) {
    var t = e.target, el = t && t.closest ? t.closest('[data-action]') : null;
    if (!el) return;
    var action = el.getAttribute('data-action');
    if (blocked(el) || (BDAY.director && BDAY.director.busy())) {
      if (el.tagName !== 'A') e.preventDefault();
      return;
    }
    try { BDAY.audio.unlock(); } catch (err) { U().fault('core:audio', err); }
    BDAY.state.step = (BDAY.state.step || 0) + 1;
    BDAY.state.lastAction = action;
    if (BDAY.director && BDAY.director.dispatch) BDAY.director.dispatch(action, el, e);
    (handlers[action] || []).slice().forEach(function (fn) {
      try { fn(el, e); } catch (err) { U().fault('action:' + action, err); }
    });
  }
  function onAction(action, fn) {
    if (!action || typeof fn !== 'function') return noop;
    (handlers[action] = handlers[action] || []).push(fn);
    return function () {
      var l = handlers[action], i = l ? l.indexOf(fn) : -1;
      if (i >= 0) l.splice(i, 1);
    };
  }
  function trigger(action, o) {
    if (!action) return false;
    var idx = o && o.index != null ? String(o.index) : null, scopes = [];
    if (ovState) scopes.push(overlayEl);
    else {
      if (BDAY.director && BDAY.director.scope) scopes = scopes.concat(BDAY.director.scope());
      scopes.push(chromeEl);
    }
    for (var i = 0; i < scopes.length; i++) {
      if (!scopes[i]) continue;
      var list = scopes[i].querySelectorAll('[data-action]');
      for (var j = 0; j < list.length; j++) {
        var el = list[j];
        if (el.getAttribute('data-action') !== action) continue;
        if (idx !== null && el.getAttribute('data-index') !== idx) continue;
        if (blocked(el)) continue;
        el.click();
        return true;
      }
    }
    return false;
  }

  /* ---- the keyboard map ---- */
  function trap(e) {
    var f = focusables(overlayEl);
    if (!f.length) { e.preventDefault(); return; }
    var a = document.activeElement, first = f[0], last = f[f.length - 1];
    var go = function (el) { // keep the wrapped focus in view (WCAG 2.4.11)
      focusEl(el);
      try { el.scrollIntoView({ block: 'nearest' }); } catch (x) { /* ignore */ }
    };
    if (e.shiftKey && (a === first || !overlayEl.contains(a))) { e.preventDefault(); go(last); }
    else if (!e.shiftKey && (a === last || !overlayEl.contains(a))) { e.preventDefault(); go(first); }
  }
  function onKey(e) {
    if (e.defaultPrevented) return;
    var k = e.key, tgt = e.target, tag = tgt && tgt.tagName;
    if (k === 'Escape' || k === 'Esc') {
      if (ovState) { e.preventDefault(); overlay.close(); }
      return;
    }
    if (ovState) { if (k === 'Tab') trap(e); return; }
    if (panelState || e.altKey || e.ctrlKey || e.metaKey) return;
    var keys = BDAY.director && BDAY.director.keys ? BDAY.director.keys() : null, a = null;
    if (!keys) return;
    if (k === 'ArrowRight' || k === 'PageDown') a = keys.next;
    else if (k === 'ArrowLeft' || k === 'PageUp') a = keys.prev;
    else if ((k === ' ' || k === 'Spacebar') && !/^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(tag || '')) a = keys.space;
    if (!a) return;
    e.preventDefault();
    trigger(a);
  }

  /* ---- controls ---- */
  /* a control's words: an empty label counts as missing (a blank tape can't be read or named) */
  function words(key, vars) {
    var s = BDAY.t(key, vars);
    if (s !== null && !s.trim()) { BDAY.notes.add('missingText', { key: 'ui.' + key }); s = null; }
    return s;
  }
  function label(btn, key, vars) {
    if (!btn) return;
    var s = words(key, vars);
    if (s === null) {
      btn.textContent = '→';
      btn.setAttribute('aria-label', 'ui.' + key);
      btn.setAttribute('data-label-missing', '');
    } else {
      btn.textContent = s;
      if (btn.hasAttribute('data-label-missing')) { btn.removeAttribute('aria-label'); btn.removeAttribute('data-label-missing'); }
    }
  }
  function control(tag, cls, key, action, o) {
    o = o || {};
    var b = U().el(tag, { type: tag === 'button' ? 'button' : null, class: cls, 'data-action': action,
      'data-index': o.index == null ? null : String(o.index), hidden: o.hidden !== false });
    label(b, key, o.vars);
    return b;
  }
  function show(el, o) {
    o = o || {};
    if (!el) return Promise.resolve();
    var was = el.hasAttribute('hidden');
    el.removeAttribute('hidden');
    if (o.focus) focusEl(el);
    if (!was) return Promise.resolve();
    var kf = o.rise === false || BDAY.env.reducedMotion ? [{ opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }];
    return U().animate(el, kf, { ms: 300, reduced: 'run', fill: 'none' });
  }
  function hide(el, o) {
    if (!el) return Promise.resolve();
    var fade = o && o.fade > 0 ? o.fade : 0;
    var p = fade && !el.hasAttribute('hidden') ? U().animate(el, [{ opacity: 1 }, { opacity: 0 }], { ms: fade, reduced: 'run', fill: 'forwards' }) : Promise.resolve();
    return p.then(function () {
      var had = el.contains(document.activeElement);
      el.setAttribute('hidden', '');
      if (fade && el.getAnimations) { try { el.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) { /* ignore */ } }
      if (had) refocus(el);
    });
  }
  function busy(els, ms) {
    var list = !els ? [] : els.length != null && !els.tagName ? Array.prototype.slice.call(els) : [els];
    list.forEach(function (n) { if (n) { n.__bdayBusy = (n.__bdayBusy || 0) + 1; n.setAttribute('aria-disabled', 'true'); } });
    return BDAY.clock.wait(ms == null ? 450 : ms).then(function () {
      list.forEach(function (n) {
        if (!n) return;
        n.__bdayBusy = Math.max(0, (n.__bdayBusy || 1) - 1);
        if (!n.__bdayBusy) n.removeAttribute('aria-disabled');
      });
    });
  }
  function say(s) {
    if (!live || !s) return;
    var t = Date.now();
    if (s === lastSay && t - lastSayAt < 1000) return;
    lastSay = s;
    lastSayAt = t;
    live.textContent = s;
  }
  function text(el, key, vars, o) {
    if (!el) return false;
    var s = BDAY.t(key, vars);
    if (s === null) { el.textContent = ''; el.setAttribute('hidden', ''); return false; }
    el.textContent = s;
    if (o && o.say) say(s);
    return true;
  }
  function fill(el, key, vars, wrap) {
    if (!el) return false;
    var parts = BDAY.t.parts(key, vars);
    if (!parts) { el.textContent = ''; el.setAttribute('hidden', ''); return false; }
    while (el.firstChild) el.removeChild(el.firstChild);
    parts.forEach(function (p) {
      if (p.name && wrap && wrap[p.name]) el.appendChild(U().el(wrap[p.name], { text: p.value }));
      else el.appendChild(document.createTextNode(p.name ? p.value : p.text));
    });
    return true;
  }
  function idleHint(ctrl, hint, ms) {
    if (!ctrl || !hint) return noop;
    var used = false, id = 0;
    var use = function () {
      used = true;
      if (id) { BDAY.clock.cancel(id); id = 0; }
      if (!hint.hasAttribute('hidden')) hide(hint);
    };
    ctrl.addEventListener('pointerdown', use);
    ctrl.addEventListener('keydown', use);
    id = BDAY.clock.after(ms == null ? 4000 : ms, function () {
      id = 0;
      if (!used && !ctrl.closest('[hidden]')) show(hint);
    });
    return function () {
      if (id) BDAY.clock.cancel(id);
      id = 0;
      ctrl.removeEventListener('pointerdown', use);
      ctrl.removeEventListener('keydown', use);
      hint.setAttribute('hidden', '');
    };
  }

  /* ---- gestures: each one ends in the same click (or swallows the click it replaced) ---- */
  function swallowClick(ms) {
    var until = Date.now() + (ms || 500);
    var h = function (e) {
      if (!e.isTrusted) return; // a trigger()'s own el.click() is the gesture's result, never swallowed
      window.removeEventListener('click', h, true);
      if (Date.now() <= until) { e.stopPropagation(); e.preventDefault(); }
    };
    window.addEventListener('click', h, true);
    setTimeout(function () { window.removeEventListener('click', h, true); }, (ms || 500) + 50);
  }
  function listen(el, map) {
    Object.keys(map).forEach(function (k) { el.addEventListener(k, map[k]); });
    return function () { Object.keys(map).forEach(function (k) { el.removeEventListener(k, map[k]); }); };
  }
  function drag(el, o) {
    if (!el || !window.PointerEvent) return noop;
    o = o || {};
    var slop = o.tapSlop == null ? 10 : o.tapSlop, id = null, sx = 0, sy = 0, dx = 0, dy = 0, moved = false;
    var end = function (e) {
      if (e.pointerId !== id) return;
      id = null;
      try { el.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      if (!moved) return; // a tap: the native click reaches the router
      swallowClick();
      var cancel = e.type === 'pointercancel';
      safeCall(o.onEnd, cancel ? 0 : dx, cancel ? 0 : dy);
    };
    return listen(el, {
      pointerdown: function (e) {
        if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
        id = e.pointerId; sx = e.clientX; sy = e.clientY; dx = dy = 0; moved = false;
        try { el.setPointerCapture(id); } catch (x) { /* ignore */ }
      },
      pointermove: function (e) {
        if (e.pointerId !== id) return;
        dx = e.clientX - sx; dy = e.clientY - sy;
        if (!moved && Math.sqrt(dx * dx + dy * dy) > slop) moved = true;
        if (moved) safeCall(o.onMove, dx, dy);
      },
      pointerup: end,
      pointercancel: end
    });
  }
  function swipe(el, o) {
    if (!el || !window.PointerEvent) return noop;
    o = o || {};
    var min = o.min == null ? 48 : o.min, id = null, sx = 0, sy = 0;
    return listen(el, {
      pointerdown: function (e) {
        if (id !== null || (e.pointerType === 'mouse' && e.button !== 0)) return;
        id = e.pointerId; sx = e.clientX; sy = e.clientY;
      },
      /* capture once it moves (not on press, so a plain tap keeps its own click target): a mouse swipe
         that ends outside a narrow element still delivers its pointerup */
      pointermove: function (e) {
        if (e.pointerId !== id || Math.abs(e.clientX - sx) < 10) return;
        try { if (!el.hasPointerCapture(id)) el.setPointerCapture(id); } catch (x) { /* ignore */ }
      },
      pointerup: function (e) {
        if (e.pointerId !== id) return;
        id = null;
        try { el.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ }
        var dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) < min || Math.abs(dx) <= 1.5 * Math.abs(dy)) return;
        swallowClick();
        safeCall(dx < 0 ? o.onLeft : o.onRight);
      },
      pointercancel: function (e) {
        if (e.pointerId !== id) return;
        id = null;
        try { el.releasePointerCapture(e.pointerId); } catch (x) { /* ignore */ }
      }
    });
  }
  function hold(btn, o) {
    o = o || {};
    if (!btn) return { complete: noop, reset: noop, off: noop };
    var dur = o.ms == null ? 1200 : o.ms, minPress = o.minPress == null ? 250 : o.minPress;
    var k = 0, mode = 'idle', pressAt = 0, offLoop = null, pid = null, keyDown = null;
    var setK = function (v) {
      k = Math.max(0, Math.min(1, v));
      btn.style.setProperty('--hold', k.toFixed(3));
      safeCall(o.onProgress, k);
    };
    var finish = function () {
      mode = 'done';
      btn.setAttribute('aria-disabled', 'true');
      safeCall(o.onComplete);
    };
    var loop = function () {
      if (offLoop) return;
      offLoop = BDAY.clock.frame(function (dt) {
        if (mode === 'pressing' || mode === 'auto') {
          setK(k + dt / dur);
          if (k < 1) return true;
          offLoop = null;
          finish();
          return false;
        }
        if (mode === 'falling') {
          setK(k - dt / 400);
          if (k > 0) return true;
          mode = 'idle';
        }
        offLoop = null;
        return false;
      });
    };
    var auto = function (deferDisable) {
      if (mode === 'auto' || mode === 'done') return;
      mode = 'auto';
      if (deferDisable) setTimeout(function () { if (mode === 'auto') btn.setAttribute('aria-disabled', 'true'); }, 0);
      else btn.setAttribute('aria-disabled', 'true');
      loop();
    };
    var press = function () {
      if (mode === 'auto' || mode === 'done' || blocked(btn)) return false;
      mode = 'pressing';
      pressAt = BDAY.clock.now();
      loop();
      return true;
    };
    var release = function () {
      if (mode !== 'pressing') return 'none';
      if (BDAY.clock.now() - pressAt < minPress) return 'quick';
      mode = 'falling';
      loop();
      safeCall(o.onRelease, k);
      return 'long';
    };
    var offEvents = listen(btn, {
      pointerdown: function (e) {
        if (pid !== null || (e.pointerType === 'mouse' && e.button !== 0) || !press()) return;
        pid = e.pointerId;
        try { btn.setPointerCapture(pid); } catch (x) { /* ignore */ }
      },
      pointerup: function (e) {
        if (e.pointerId !== pid) return;
        pid = null;
        var r = release();
        if (r === 'quick') auto(true); else if (r === 'long') swallowClick(500);
      },
      pointercancel: function (e) {
        if (e.pointerId !== pid) return;
        pid = null;
        if (mode === 'pressing') { mode = 'falling'; loop(); }
      },
      keydown: function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (!e.repeat && !keyDown && press()) keyDown = 'Enter';
        } else if ((e.key === ' ' || e.key === 'Spacebar') && !e.repeat && !keyDown && press()) keyDown = 'Space';
      },
      keyup: function (e) {
        var r;
        if (keyDown === 'Enter' && e.key === 'Enter') {
          keyDown = null;
          e.preventDefault();
          r = release();
          if (r === 'quick') { mode = 'idle'; btn.click(); auto(false); }
        } else if (keyDown === 'Space' && (e.key === ' ' || e.key === 'Spacebar')) {
          keyDown = null;
          r = release();
          if (r === 'quick') auto(true); else if (r === 'long') e.preventDefault();
        }
      }
    });
    return {
      complete: function () { auto(false); },
      reset: function () {
        if (offLoop) { offLoop(); offLoop = null; }
        mode = 'idle'; pid = null; keyDown = null;
        k = 0;
        btn.style.setProperty('--hold', '0');
        btn.removeAttribute('aria-disabled');
      },
      off: function () { offEvents(); if (offLoop) { offLoop(); offLoop = null; } }
    };
  }

  /* ---- chrome: slate (director), sound hint / music toggle (audio events) ---- */
  var chrome = {
    mode: function (m) {
      if (!chromeEl) return;
      chromeEl.classList.toggle('is-dim', m === 'dim');
      chromeEl.classList.toggle('is-off', m === 'off');
    },
    slate: function (n, total) {
      if (slateEl && text(slateEl, 'chrome.slate', { n: n, total: total })) slateEl.removeAttribute('hidden');
    }
  };
  function syncAudio(d) {
    d = d || {};
    var st = d.state, showToggle = st !== 'missing' && (!!d.everPlayed || st === 'blocked');
    if (hintEl) {
      if (showToggle) hintEl.setAttribute('hidden', '');
      else if (text(hintEl, 'chrome.soundHint')) hintEl.removeAttribute('hidden');
    }
    if (!toggleEl) return;
    if (!showToggle) {
      if (toggleEl.contains(document.activeElement)) refocus(toggleEl);
      toggleEl.setAttribute('hidden', '');
      return;
    }
    var playing = !d.userPaused && (st === 'playing' || st === 'hushed'), key = playing ? 'chrome.pauseMusic' : 'chrome.playMusic';
    var s = words(key);
    toggleEl.setAttribute('data-state', playing ? 'playing' : 'paused');
    if (toggleLabel) toggleLabel.textContent = s === null ? '→' : s;
    if (s === null) toggleEl.setAttribute('aria-label', 'ui.' + key); else toggleEl.removeAttribute('aria-label');
    toggleEl.removeAttribute('hidden');
  }

  /* ---- panels (boot only): rehearsal notes, the deep-link roll ---- */
  function panel(o) {
    o = o || {};
    return new Promise(function (resolve) {
      var b = U().el('button', { type: 'button', class: 'panel-note', 'data-action': o.action || 'dismiss-notes' });
      if (o.heading) b.appendChild(U().el('span', { class: 'panel-note__heading', text: o.heading }));
      (o.lines || []).forEach(function (l) { if (l) b.appendChild(U().el('span', { class: 'panel-note__line', text: l })); });
      if (o.footer) b.appendChild(U().el('span', { class: 'panel-note__footer', text: o.footer }));
      document.body.appendChild(b);
      blockAll('panel', true);
      document.documentElement.setAttribute('data-overlay', 'notes');
      BDAY.state.overlay = 'notes';
      panelState = { el: b, resolve: resolve };
      focusEl(b);
    });
  }
  function closePanel() {
    if (!panelState) return;
    var p = panelState;
    panelState = null;
    if (p.el.parentNode) p.el.parentNode.removeChild(p.el);
    blockAll('panel', false);
    document.documentElement.removeAttribute('data-overlay');
    BDAY.state.overlay = null;
    p.resolve();
  }

  /* ---- the overlay frame (content: letter.js) ---- */
  var overlay = {
    open: function (name, o) {
      o = o || {};
      if (!overlayEl || !name) return;
      if (ovState) overlay.close();
      var returnTo = o.returnTo || document.activeElement;
      while (overlayEl.firstChild) overlayEl.removeChild(overlayEl.firstChild);
      ovState = { name: name, returnTo: returnTo };
      document.documentElement.setAttribute('data-overlay', name);
      BDAY.state.overlay = name;
      blockAll('overlay', true);
      overlayEl.removeAttribute('hidden');
      if (typeof o.build === 'function') { try { o.build(overlayEl); } catch (err) { U().fault('core:ui', err); } }
      U().animate(overlayEl, [{ opacity: 0 }, { opacity: 1 }], { ms: BDAY.env.reducedMotion ? 120 : 300, reduced: 'run', fill: 'none' });
      var f = o.focus || focusables(overlayEl)[0];
      if (f) focusEl(f); else focusRoot(overlayEl);
      BDAY.emit('overlay', { name: name });
    },
    close: function () {
      if (!ovState) return;
      var st = ovState;
      ovState = null;
      overlayEl.setAttribute('hidden', '');
      while (overlayEl.firstChild) overlayEl.removeChild(overlayEl.firstChild);
      ['aria-labelledby', 'aria-label', 'class'].forEach(function (a) { if (a !== 'class') overlayEl.removeAttribute(a); });
      overlayEl.className = 'overlay';
      blockAll('overlay', false);
      document.documentElement.removeAttribute('data-overlay');
      BDAY.state.overlay = null;
      var r = st.returnTo;
      if (r && r.focus && document.documentElement.contains(r) && !blocked(r)) focusEl(r); else afterTransition();
      BDAY.emit('overlay', { name: null });
    },
    current: function () { return ovState ? ovState.name : null; }
  };

  /* core-internal: the director calls it when a transition ends */
  function afterTransition() {
    var pf = pendingFocus;
    pendingFocus = null;
    if (pf && document.documentElement.contains(pf) && !pf.closest('[hidden],[inert]')) { focusEl(pf); return; }
    var a = document.activeElement;
    if (!a || a === document.body || a.closest('[hidden],[inert]')) {
      var cur = BDAY.director && BDAY.director.current();
      if (cur && !ovState && !panelState) focusRoot(BDAY.director.ui(cur));
    }
  }

  BDAY.ui = {
    init: function () {
      live = document.getElementById('live');
      stage = document.querySelector('.stage');
      uiLayer = document.querySelector('.ui-layer');
      chromeEl = document.querySelector('.chrome');
      slateEl = chromeEl && chromeEl.querySelector('.slate');
      hintEl = chromeEl && chromeEl.querySelector('.chrome__hint');
      toggleEl = chromeEl && chromeEl.querySelector('.music-toggle');
      toggleLabel = toggleEl && toggleEl.querySelector('.music-toggle__label');
      overlayEl = document.querySelector('.overlay');
      document.addEventListener('click', onClick, false);
      document.addEventListener('keydown', onKey, false);
      BDAY.state.step = 0;
      BDAY.state.lastAction = null;
      BDAY.state.overlay = null;
      BDAY.on('audio', syncAudio);
      syncAudio({ state: BDAY.audio.state(), userPaused: BDAY.audio.userPaused, everPlayed: false });
      onAction('toggle-music', function () { BDAY.audio.toggle(); });
      onAction('dismiss-notes', closePanel);
      onAction('roll', closePanel);
    },
    onAction: onAction, trigger: trigger,
    tape: function (key, action, o) {
      o = o || {};
      return control('button', 'tape' + (o.variant === 'gaffer' ? ' tape--gaffer' : o.variant === 'hold' ? ' tape--hold' : ''), key, action, o);
    },
    ghost: function (key, action, o) { return control('button', 'ghost', key, action, o); },
    linkTape: function (key, href, action, o) {
      var a = control('a', 'tape tape--gaffer', key, action || 'reply', o);
      a.setAttribute('href', href);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener');
      return a;
    },
    show: show, hide: hide, busy: busy, text: text, label: label, fill: fill, say: say, idleHint: idleHint,
    drag: drag, swipe: swipe, hold: hold,
    chrome: chrome, panel: panel, overlay: overlay,
    block: block, afterTransition: afterTransition
  };
})(window.BDAY = window.BDAY || {});
