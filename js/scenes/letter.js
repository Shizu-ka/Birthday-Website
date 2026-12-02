/* js/scenes/letter.js · the read-it-all letter (SPEC 2.6 "The letter overlay", 6.6.4 item 4, 7.6).
   Registers the global actions read-all, save-letter and close-letter, fills the .overlay frame
   that ui.js owns, and draws "Save it as a picture": a 1080 px PNG of text only (never images,
   so the canvas is never tainted on file://). Package cue-cards-and-letter. */
(function (BDAY) {
  'use strict';
  var WIDTH = 1080, MAX_H = 15000, broken = false, view = null;

  function U() { return BDAY.util; }
  function when() {
    var w = BDAY.show && BDAY.show.wishTime;
    return w instanceof Date && !isNaN(w.getTime()) ? w : U().now();
  }
  /* every word of the letter, from config: heading, one stanza per card, sign-off, stamp */
  function words() {
    var w = when();
    return {
      heading: BDAY.t('letter.heading'),
      stanzas: (BDAY.cfg.cards || []).map(function (c) { return c.slice(); }),
      signoff: BDAY.t('letter.signoff'),
      stamp: BDAY.t('letter.stamp', { date: U().fmtDate(w), time: U().fmtTime(w) })
    };
  }
  function plain(W) {
    return [W.heading].concat(W.stanzas.map(function (s) { return s.join('\n'); }), [W.signoff, W.stamp])
      .filter(function (s) { return !!s; }).join('\n\n');
  }

  /* ---- the overlay content ---- */
  function open(opener) {
    if (!BDAY.cfg.cards || !BDAY.cfg.cards.length) return;
    var el = U().el, W = words(), n = W.stanzas.length;
    var v = { words: W, saving: false };
    var head = el('p', { class: 'label letter-heading', id: 'letter-heading' });
    var labelled = BDAY.ui.text(head, 'letter.heading');
    v.close = BDAY.ui.ghost('letter.close', 'close-letter', { hidden: false });
    v.save = BDAY.ui.tape('letter.save', 'save-letter', { hidden: broken });
    v.status = el('p', { class: 'note letter-status', hidden: true });
    v.sheet = el('div', { class: 'letter-sheet' },
      W.stanzas.map(function (lines, i) {
        return el('div', { class: 'letter-stanza' + (i === n - 1 ? ' letter-stanza--last' : '') },
          lines.map(function (l) { return el('p', { text: l }); }));
      }),
      W.signoff ? el('p', { class: 'letter-signoff', text: W.signoff }) : null,
      W.stamp ? el('p', { class: 'letter-stamp', text: W.stamp }) : null);
    v.img = el('img', { class: 'letter-image', alt: plain(W), hidden: true });
    var content = el('div', { class: 'letter-page' },
      el('div', { class: 'letter-head' }, labelled ? head : el('span'), v.close),
      v.sheet, v.img,
      el('div', { class: 'letter-foot' }, v.save, v.status));
    /* the dialog's Tab wrap focuses without scrolling: bring the tape into view when it gets focus */
    v.save.addEventListener('focus', function () { try { reveal(v.save); } catch (err) { U().fault('action:read-all', err); } });
    BDAY.ui.overlay.open('letter', {
      returnTo: opener,
      focus: v.close,
      build: function (o) {
        view = v;                                       // set here: open() may first close another overlay
        if (labelled) o.setAttribute('aria-labelledby', 'letter-heading');
        o.appendChild(content);
        o.scrollTop = 0;
      }
    });
  }

  /* scroll the dialog so a focused control and its 8 px ring clear the sticky row and the bottom edge */
  function reveal(node) {
    var box = node.closest('.overlay'), head = box && box.querySelector('.letter-head');
    if (!box) return;
    var r = node.getBoundingClientRect(), b = box.getBoundingClientRect(), m = parseFloat(U().token('--sp-5')) || 24;
    var top = b.top + (head ? head.getBoundingClientRect().height : 0);
    if (r.bottom + m > b.bottom) box.scrollTop += r.bottom + m - b.bottom;
    else if (r.top - m < top) box.scrollTop -= top + m - r.top;
  }

  /* ---- the file name: ui.letter.fileName, lower-cased, spaces → hyphens ---- */
  function fileName() {
    var s = BDAY.t('letter.fileName') || BDAY.t('letter.heading') || '';
    try { s = s.toLocaleLowerCase(BDAY.cfg.locale); } catch (e) { s = s.toLowerCase(); }
    s = s.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim().replace(/\s+/g, '-').replace(/-{2,}/g, '-').replace(/^[-.]+|[-.]+$/g, '');
    return s || when().toISOString().slice(0, 10);
  }

  /* ---- the picture: colours from the tokens, his hand from the page's own fonts ---- */
  function triplet(name, hex) {
    var s = U().token(name), m;
    if (hex) {
      m = /^#([0-9a-f]{6})$/i.exec(s);
      if (m) { var x = parseInt(m[1], 16); return [x >> 16 & 255, x >> 8 & 255, x & 255]; }
      return null;
    }
    m = s.split(',').map(function (c) { return parseInt(c, 10); });
    return m.length === 3 && m.every(function (c) { return isFinite(c); }) ? m : null;
  }
  function mix(a, b, k) { return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * k); }); }
  function rgba(c) { return 'rgb(' + c.join(',') + ')'; }
  function wrap(x, text, maxW) {
    var out = [], cur = '';
    String(text).split(/\s+/).filter(Boolean).forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (x.measureText(t).width <= maxW) { cur = t; return; }
      if (cur) out.push(cur);
      cur = '';
      if (x.measureText(w).width <= maxW) { cur = w; return; }
      U().graphemes(w).forEach(function (g) {         // a word longer than the line: break it, never cut it
        if (cur && x.measureText(cur + g).width > maxW) { out.push(cur); cur = g; } else cur += g;
      });
    });
    if (cur) out.push(cur);
    /* no lone last word (like text-wrap: pretty on the sheet): pull one word down when it still fits */
    var n = out.length;
    if (n > 1 && out[n - 1].indexOf(' ') < 0) {
      var prev = out[n - 2], cut = prev.lastIndexOf(' ');
      if (cut > 0 && x.measureText(prev.slice(cut + 1) + ' ' + out[n - 1]).width <= maxW) {
        out[n - 1] = prev.slice(cut + 1) + ' ' + out[n - 1];
        out[n - 2] = prev.slice(0, cut);
      }
    }
    return out;
  }
  /* lay the letter out at scale s: a list of { font, lines, lh, gap, track, hang } blocks */
  function blocks(x, W, s) {
    var hand = U().token('--font-hand') || 'sans-serif', script = U().token('--font-script') || 'monospace';
    var inner = WIDTH - 2 * 104, list = [], loc = BDAY.cfg.locale;
    var add = function (font, size, text, lh, gap, o) {
      if (!text) return;
      o = o || {};
      x.font = font.replace('{px}', Math.round(size * s) + 'px');
      var t = o.upper ? (function () { try { return text.toLocaleUpperCase(loc); } catch (e) { return text.toUpperCase(); } })() : text;
      var hang = o.hang ? Math.round(size * o.hang * s) : 0, lines = o.track ? [t] : wrap(x, t, inner - hang);
      list.push({ font: x.font, lines: lines, lh: Math.round(size * lh * s), gap: Math.round(gap * s), track: o.track ? size * o.track * s : 0, hang: hang });
    };
    add('700 {px} ' + script, 32, W.heading, 1.3, 0, { upper: true, track: 0.14 });
    W.stanzas.forEach(function (lines, i) {
      var last = i === W.stanzas.length - 1, size = last ? 64 : 50;     // step-2, and step-3 for the last stanza
      lines.forEach(function (l, j) { add('700 {px} ' + hand, size, l, last ? 1.22 : 1.28, j ? 0 : i ? size * 1.1 : 80, { hang: 0.8 }); });
    });
    add('700 {px} ' + hand, 50, W.signoff, 1.28, 55);
    add('italic 400 {px} ' + script, 32, W.stamp, 1.4, 48);
    return list;
  }
  function measure(list) {
    var h = 112;
    list.forEach(function (b) { h += b.gap + b.lines.length * b.lh; });
    return h + 112;
  }
  function draw(W) {
    var cv = document.createElement('canvas'), x = cv.getContext && cv.getContext('2d');
    if (!x) return null;
    var s = 1, list = blocks(x, W, s), H = measure(list);
    if (H > MAX_H) { s = MAX_H / H * 0.98; list = blocks(x, W, s); H = measure(list); }
    cv.width = WIDTH;
    cv.height = Math.min(MAX_H, Math.ceil(H));
    var wick = triplet('--rgb-wick') || [255, 241, 214], tung = triplet('--rgb-tungsten') || wick;
    var mid = triplet('--rgb-midnight') || [11, 13, 27], ink = triplet('--c-ink', true) || mid;
    var g = x.createLinearGradient(0, 0, 0, cv.height);   // card stock: lamp-warm towards the bottom
    g.addColorStop(0, rgba(wick));
    g.addColorStop(0.3, rgba(wick));
    g.addColorStop(1, rgba(mix(mix(wick, tung, 0.11), mid, 0.05)));
    x.fillStyle = g;
    x.fillRect(0, 0, cv.width, cv.height);
    x.fillStyle = rgba(ink);
    x.textBaseline = 'middle';
    var y = 112;
    list.forEach(function (b) {
      x.font = b.font;
      y += b.gap;
      b.lines.forEach(function (line, j) {
        var cy = y + b.lh / 2, left = 104 + (j ? b.hang : 0);   // a line that wraps hangs, as on the sheet
        if (b.track) {
          U().graphemes(line).forEach(function (ch) { x.fillText(ch, left, cy); left += x.measureText(ch).width + b.track; });
        } else x.fillText(line, left, cy);
        y += b.lh;
      });
    });
    return cv;
  }

  /* ---- save: download where downloads work; else the PNG replaces the sheet, to press and hold ---- */
  function deliver(v, cv) {
    return new Promise(function (resolve, reject) {
      if (!BDAY.env.canDownload) {
        v.img.src = cv.toDataURL('image/png');
        resolve('savedIos');
        return;
      }
      var go = function (href, revoke) {
        var a = U().el('a', { href: href, download: fileName() + '.png' });
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (revoke) BDAY.clock.after(60000, function () { try { (window.URL || window.webkitURL).revokeObjectURL(href); } catch (e) { /* ignore */ } });
        resolve('saved');
      };
      var URLs = window.URL || window.webkitURL;
      if (typeof cv.toBlob !== 'function' || !URLs || typeof URLs.createObjectURL !== 'function') {
        go(cv.toDataURL('image/png'), false);
        return;
      }
      cv.toBlob(function (blob) {
        try {
          if (!blob) throw new Error('the canvas gave no PNG');
          go(URLs.createObjectURL(blob), true);
        } catch (err) { reject(err); }
      }, 'image/png');
    });
  }
  function save(btn) {
    var v = view;
    if (!v || v.saving || broken || btn !== v.save) return;
    v.saving = true;
    btn.setAttribute('aria-disabled', 'true');
    var W = v.words;
    Promise.all([
      BDAY.fonts.load('700 1em "Shantell Sans"', plain(W)),
      BDAY.fonts.load('700 1em "Courier Prime"', W.heading || ''),
      BDAY.fonts.load('italic 400 1em "Courier Prime"', W.stamp || '')
    ]).then(function () {
      if (view !== v) return null;                       // closed meanwhile: nothing to show
      var cv = draw(W);
      if (!cv) throw new Error('no 2D canvas');
      return deliver(v, cv);
    }).then(function (key) {
      v.saving = false;
      if (!key || view !== v) return;
      if (key === 'savedIos') { v.sheet.hidden = true; v.img.hidden = false; }
      BDAY.ui.hide(v.save);                              // the status line replaces the tape
      if (BDAY.ui.text(v.status, 'letter.' + key, null, { say: true })) BDAY.ui.show(v.status);
    }).then(null, function (err) {
      v.saving = false;
      broken = true;                                     // the save tape hides, for good
      console.warn('[letter] the picture could not be made:', err && err.message ? err.message : err);
      if (view === v) { v.save.removeAttribute('aria-disabled'); BDAY.ui.hide(v.save); }
    });
  }

  /* ---- the global actions (SPEC 6.6.4 item 4): the card and curtain docks only place read-all tapes ---- */
  BDAY.ui.onAction('read-all', function (el) { open(el); });
  BDAY.ui.onAction('save-letter', function (el) { save(el); });
  BDAY.ui.onAction('close-letter', function () { BDAY.ui.overlay.close(); });
  BDAY.on('overlay', function (d) { if (!d || d.name !== 'letter') view = null; });
})(window.BDAY = window.BDAY || {});
