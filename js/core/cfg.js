/* js/core/cfg.js · BDAY.cfg, BDAY.t, BDAY.notes, BDAY.photos (SPEC 5, 6.5.2)
   Never throws: every field is read in try/catch and falls back to its default. */
(function (BDAY) {
  'use strict';
  var noop = function () {};
  var has = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); };
  var ui = {}, globals = {}, pending = [], notesList = [], noteSeen = {}, missingSeen = {};

  function str(v) { return typeof v === 'string' ? v : typeof v === 'number' && isFinite(v) ? String(v) : ''; }
  function num(v) {
    var n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && isFinite(n) ? n : null;
  }
  function safe(fn, d) { try { var v = fn(); return v === undefined ? d : v; } catch (e) { return d; } }

  /* ---- the sign's text (5.2, 4.3 step 1) ----
     Emoji can't be lit: a colour glyph samples as one solid blob of bulbs. A heart becomes the text
     heart (U+2665 + U+FE0E, drawn like a letter); any other emoji grapheme is left out. */
  var HEARTS = [0x2764, 0x2763, 0x2665, 0x1F493, 0x1F495, 0x1F496, 0x1F497, 0x1F498, 0x1F499, 0x1F49A, 0x1F49B,
    0x1F49C, 0x1F49D, 0x1F49E, 0x1F49F, 0x1F9E1, 0x1F5A4, 0x1F90D, 0x1F90E, 0x1FA75, 0x1FA76, 0x1FA77];
  /* the BMP characters that are emoji by default (Unicode Emoji_Presentation=Yes) */
  var EMOJI_BMP = /[\u231A\u231B\u23E9-\u23EC\u23F0\u23F3\u25FD\u25FE\u2614\u2615\u2648-\u2653\u267F\u2693\u26A1\u26AA\u26AB\u26BD\u26BE\u26C4\u26C5\u26CE\u26D4\u26EA\u26F2\u26F3\u26F5\u26FA\u26FD\u2705\u270A\u270B\u2728\u274C\u274E\u2753-\u2755\u2757\u2795-\u2797\u27B0\u27BF\u2B1B\u2B1C\u2B50\u2B55]/;
  function unemoji(s) {
    var dropped = false;
    var text = BDAY.util.graphemes(s).map(function (g) {
      var cps = Array.from(g).map(function (c) { return c.codePointAt(0); });
      if (HEARTS.indexOf(cps[0]) >= 0) return '\u2665\uFE0E';
      var emoji = EMOJI_BMP.test(g) || cps.some(function (c) {   // VS16, a keycap, the pictograph planes, flag tags
        return c === 0xFE0F || c === 0x20E3 || (c >= 0x1F000 && c <= 0x1FAFF) || (c >= 0xE0020 && c <= 0xE007F);
      });
      if (emoji) dropped = true;
      return emoji ? '' : g;
    }).join('').replace(/\s+/g, ' ').trim();
    return { text: text, dropped: dropped };
  }
  function signText(v, out) {
    var prep = function (x) {
      var w = str(x).replace(/\s+/g, ' ').trim();
      if (w.normalize) w = w.normalize('NFC');
      try { w = w.toLocaleUpperCase(out.locale); } catch (e) { w = w.toUpperCase(); }
      return unemoji(w);
    };
    /* lights, else her name; emoji-only lights fall back to her name, an emoji-only name to a heart */
    var u = prep(v), dropped = u.dropped;
    if (!u.text) { u = prep(out.name); dropped = dropped || u.dropped; }
    var s = u.text || (dropped ? '\u2665\uFE0E' : '');
    var g = BDAY.util.graphemes(s);
    if (g.length > 20) {
      var cut = g.slice(0, 20), sp = g[20] === ' ' ? 20 : cut.lastIndexOf(' ');
      s = (sp > 0 ? g.slice(0, sp) : cut).join('').trim();
      pending.push(['signTrimmed', { lights: s }]);
    }
    if (dropped) pending.push(['signEmoji', { lights: s }]);
    return s;
  }
  function replyLink(v) {
    var s = str(v).trim();
    if (!s) return '';
    if (/^(https?:|mailto:|sms:|tel:)/i.test(s)) return s;
    pending.push(['replyRefused', {}]);
    return '';
  }
  function birthday(v) {
    var s = str(v).trim();
    if (!s) return null;
    var d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? BDAY.util.parseDate(s) : null;
    if (!d) pending.push(['dateInvalid', { value: s }]);
    return d;
  }
  function candles(age, n) {
    if (age !== null) return String(age).split('').map(function (d) { return { kind: 'digit', digit: d }; });
    var c = num(n);
    c = c === null ? 5 : Math.max(1, Math.min(9, Math.round(c)));
    var out = [];
    for (var i = 0; i < c; i++) out.push({ kind: 'plain' });
    return out;
  }

  /* ---- photos (5.3) + the ?photos / ?shapes test hooks (6.7) ---- */
  var RATIOS = [[16, 9], [3, 4], [1, 1], [9, 16], [21, 9], [4, 5], [2, 3], [3, 2]];
  var TEST_CAPS = ['', 'A short test caption.',
    'A long test caption of about one hundred and ten characters, to check that captions balance and never cut.'];
  function shapes(count) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var r = RATIOS[i % RATIOS.length], w = r[0] >= r[1] ? 960 : Math.round(960 * r[0] / r[1]);
      var h = r[0] >= r[1] ? Math.round(960 * r[1] / r[0]) : 960, src = '';
      try {
        var c = document.createElement('canvas'), g;
        c.width = w; c.height = h; g = c.getContext('2d');
        var grd = g.createLinearGradient(0, 0, w, h);
        grd.addColorStop(0, ['#2b3a67', '#5a2e4a', '#24513f', '#5b4a1f'][i % 4]);
        grd.addColorStop(1, '#0b0d1b');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,241,214,.5)'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
        g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.lineWidth = 2; g.stroke();
        g.fillStyle = '#FFF1D6'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '700 ' + Math.round(Math.min(w, h) / 9) + 'px "Courier New", monospace';
        g.fillText('TEST ' + (i + 1) + ' · ' + r[0] + ':' + r[1], w / 2, h / 2);
        src = c.toDataURL('image/jpeg', 0.85);
      } catch (e) { src = ''; }
      if (src) out.push({ src: src, caption: TEST_CAPS[i % TEST_CAPS.length] });
    }
    return out;
  }
  function photos(list, p) {
    var src = (Array.isArray(list) ? list : []).map(function (e) {
      if (typeof e === 'string') return { src: e.trim(), caption: '' };
      return e && typeof e === 'object' ? { src: str(e.src).trim(), caption: str(e.caption).trim() } : null;
    }).filter(function (e) { return e && e.src; });
    var n = p.photos != null ? Math.max(0, Math.min(12, p.photos)) : null;
    if (p.shapes) return shapes(n === null ? 8 : n);
    if (n !== null) {
      var cyc = [];
      for (var i = 0; i < n && src.length; i++) cyc.push(src[i % src.length]);
      src = cyc;
    }
    if (src.length > 12) { pending.push(['tooManyPhotos', {}]); src = src.slice(0, 12); }
    return src;
  }
  function music(m, p) {
    m = m && typeof m === 'object' ? m : {};
    var vol = num(m.volume), beat = num(m.beat);
    if (beat === null || beat < 0.3 || beat > 1.2) beat = 0.673;
    return { src: p.audio === '0' ? '' : str(m.src).trim(),
      volume: vol === null ? 0.9 : Math.max(0, Math.min(1, vol)),
      nameAt: num(m.nameAt), beat: beat, songLength: num(m.songLength) };
  }

  /* ---- the message → cue cards (5.3) + ?lines (6.7) ---- */
  function groupsOf(text) {
    var groups = [], cur = [];
    String(text).split(/\r\n|\r|\n/).forEach(function (line) {
      var l = line.trim();
      if (l) cur.push(l); else if (cur.length) { groups.push(cur); cur = []; }
    });
    if (cur.length) groups.push(cur);
    return groups;
  }
  function split(g) {
    var k = Math.ceil(g.length / 5), base = Math.floor(g.length / k), rem = g.length % k, out = [], i = 0;
    for (var j = 0; j < k; j++) { var s = base + (j < rem ? 1 : 0); out.push(g.slice(i, i + s)); i += s; }
    return out;
  }
  function threes(lines) {
    var n = lines.length, k = Math.ceil(n / 3), sizes = [], out = [], i = 0, j;
    if (n <= 3) return [lines.slice()];
    for (j = 0; j < k; j++) sizes.push(3);
    for (j = 0; j < k * 3 - n; j++) sizes[k - 1 - j] -= 1;
    sizes.forEach(function (s) { out.push(lines.slice(i, i + s)); i += s; });
    return out;
  }
  function message(m, nLines) {
    var groups = groupsOf(Array.isArray(m) ? m.map(str).join('\n') : str(m));
    if (nLines != null) {
      var out = [], count = 0, gi = 0, n = Math.max(0, nLines);
      while (groups.length && count < n) {
        var take = groups[gi % groups.length].slice(0, n - count);
        out.push(take); count += take.length; gi++;
      }
      groups = out;
    }
    var lines = [], cards = [];
    groups.forEach(function (g) { lines.push.apply(lines, g); });
    if (groups.length === 1) cards = threes(groups[0]);
    else groups.forEach(function (g) {
      if (g.length > 5) { pending.push(['cardSplit', {}]); cards.push.apply(cards, split(g)); } else cards.push(g);
    });
    return { lines: lines, cards: cards };
  }

  /* ---- init: called once by boot ---- */
  function init(rawIn, params) {
    var r = rawIn && typeof rawIn === 'object' ? rawIn : {}, p = params || {}, out = {};
    pending = [];
    ui = safe(function () { return r.ui && typeof r.ui === 'object' ? r.ui : {}; }, {});
    out.locale = safe(function () {
      var l = str(r.locale).trim() || 'en-US';
      new Intl.DateTimeFormat(l); // throws on an invalid tag
      return l;
    }, 'en-US');
    out.clock = r.clock === '24h' ? '24h' : '12h';
    out.name = safe(function () { return str(p.name != null ? p.name : r.name).trim(); }, '');
    out.nickname = safe(function () { return str(r.nickname).trim(); }, '') || out.name;
    out.from = safe(function () { return str(p.from != null ? p.from : r.from).trim(); }, '');
    out.lights = safe(function () { return signText(p.lights != null ? p.lights : r.lights, out); }, '');
    out.portrait = safe(function () { return str(r.portrait).trim(); }, '');
    out.replyLink = safe(function () { return replyLink(p.reply != null ? p.reply : r.replyLink); }, '');
    out.birthday = safe(function () { return birthday(p.date != null ? p.date : r.birthdayDate); }, null);
    out.age = safe(function () {
      var a = num(p.age != null ? p.age : r.age);
      return a !== null && a === Math.floor(a) && a >= 1 && a <= 999 ? a : null;
    }, null);
    out.candles = safe(function () { return candles(out.age, p.candles != null ? p.candles : r.candles); }, candles(null, 5));
    out.photos = safe(function () { return photos(r.photos, p); }, []);
    out.music = safe(function () { return music(r.music, p); }, music({}, {}));
    var msg = safe(function () { return message(r.message, p.lines); }, { lines: [], cards: [] });
    out.lines = msg.lines;
    out.cards = msg.cards;
    out.analyticsId = safe(function () {
      var id = str(r.googleAnalyticsId).trim();
      return /^G-[A-Z0-9]{4,}$/i.test(id) ? id : '';
    }, '');
    out.ui = ui;
    out.init = init;
    globals = { name: out.name, nickname: out.nickname, from: out.from, lights: out.lights, age: out.age };
    BDAY.cfg = Object.freeze(out);
    BDAY.state.notes = [];
    if (!out.name) missing('name');
    safe(function () { scanWords(ui, 'ui', 0); });
    pending.forEach(function (n) { addNote(n[0], n[1]); });
    pending = [];
    return BDAY.cfg;
  }

  /* ---- words ---- */
  function lookup(key) {
    var parts = String(key).split('.'), v = ui;
    for (var i = 0; i < parts.length; i++) {
      if (!v || typeof v !== 'object' || !has(v, parts[i])) return undefined;
      v = v[parts[i]];
    }
    return v;
  }
  function missing(key) {
    if (missingSeen[key]) return;
    missingSeen[key] = true;
    addNote('missingText', { key: key === 'name' ? 'name' : 'ui.' + key });
  }
  function value(name, vars) { return vars && has(vars, name) ? vars[name] : globals[name]; }
  /* every {word} the page fills in (config.js lists the first nine above ui; the rest are the notes') */
  var WORDS = { name: 1, nickname: 1, from: 1, lights: 1, age: 1, time: 1, date: 1, n: 1, total: 1,
    scene: 1, file: 1, seconds: 1, value: 1, key: 1, word: 1 };
  /* init: a {word} the page doesn't know (a typo, or a translated {nama}) gets a rehearsal note */
  function scanWords(o, path, depth) {
    if (!o || typeof o !== 'object' || depth > 6) return;
    Object.keys(o).forEach(function (k) {
      var v = o[k], key = path + '.' + k, re = /\{(\w+)\}/g, m;
      if (typeof v === 'string') {
        while ((m = re.exec(v))) if (!has(WORDS, m[1])) pending.push(['unknownWord', { key: key, word: m[0] }]);
      } else if (v && typeof v === 'object' && !Array.isArray(v)) scanWords(v, key, depth + 1);
    });
  }
  /* [{ text } | { name, value }] or null (missing key / not a string / an empty placeholder).
     A known word with an empty value ({from} = "") hides the line; an unknown word is left out
     and the rest of the line is shown (scanWords noted it). */
  function parts(key, vars) {
    var v = lookup(key);
    if (v === undefined) { missing(key); return null; }
    if (typeof v !== 'string') return null;
    var out = [], re = /\{(\w+)\}/g, last = 0, m, cut = false;
    var text = function (s) {
      var prev = out[out.length - 1];
      if (cut && prev && !prev.name) {   // where a word was left out: no doubled space, no stranded comma
        prev.text = prev.text.replace(!s || /^[.!?)\u2026]/.test(s) ? /[\s,;:\u2013\u2014]+$/ : /\s+$/, '') + s;
      } else if (s) out.push({ text: cut && !prev ? s.replace(/^[\s,;:]+/, '') : s });
      cut = false;
    };
    while ((m = re.exec(v))) {
      text(v.slice(last, m.index));
      last = re.lastIndex;
      if (!has(WORDS, m[1]) && !has(vars, m[1])) { cut = true; continue; }
      var val = value(m[1], vars);
      if (val === '' || val === null || val === undefined) return null;
      out.push({ name: m[1], value: String(val) });
    }
    text(v.slice(last));
    return out;
  }
  function t(key, vars) {
    var p = parts(key, vars);
    return p ? p.map(function (x) { return x.name ? x.value : x.text; }).join('') : null;
  }
  t.has = function (key) { return typeof lookup(key) === 'string'; };
  t.parts = parts;

  /* ---- rehearsal notes (5.5) ---- */
  function addNote(key, vars) {
    var id = key + '|' + safe(function () { return JSON.stringify(vars || {}); }, '');
    if (noteSeen[id]) return;
    noteSeen[id] = true;
    var text = t('rehearsal.' + key, vars) || key;
    try { console.warn('[rehearsal]', text); } catch (e) { /* ignore */ }
    notesList.push({ key: key, text: text });
    BDAY.state.notes = notesList.map(function (n) { return n.key; });
  }

  /* ---- photos: preload at boot, every file settles once ----
     Boot only learns each file's size (8.3): no decode() here and no Image kept in the entry, so
     no decoded bitmap is pinned (twelve phone-camera photos are ~200 MB decoded). The projector
     decodes one slide ahead into its own two slots. */
  var items = [], portraitItem = null;
  function loadItem(e, noteKey) {
    var it = { src: e.src, caption: e.caption || '', status: 'loading', entry: null, fail: noop };
    it.promise = new Promise(function (resolve) {
      var img = new Image();
      var fail = function () {
        if (it.status === 'loading') { it.status = 'failed'; addNote(noteKey, { file: e.src }); }
        resolve();
      };
      it.fail = fail;
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight;
        img.onload = img.onerror = null;
        img = null;
        if (it.status !== 'loading') { resolve(); return; }
        if (!w || !h) { fail(); return; }
        it.status = 'ok';
        it.entry = { src: e.src, caption: it.caption, w: w, h: h, ratio: w / h };
        resolve();
      };
      img.onerror = function () { img.onload = img.onerror = null; img = null; fail(); };
      img.src = e.src;
    });
    return it;
  }
  function usable() { return items.filter(function (it) { return it.status !== 'failed'; }); }
  BDAY.photos = {
    ready: Promise.resolve(),
    preload: function () {
      var c = BDAY.cfg || {};
      items = (c.photos || []).map(function (e) { return loadItem(e, 'photoFailed'); });
      portraitItem = c.portrait ? loadItem({ src: c.portrait, caption: '' }, 'portraitFailed') : null;
      BDAY.photos.ready = Promise.all(items.map(function (it) { return it.promise; })
        .concat(portraitItem ? [portraitItem.promise] : [])).then(noop, noop);
    },
    count: function () { return usable().length; },
    list: function () {
      return items.filter(function (it) { return it.status === 'ok'; }).map(function (it) { return it.entry; });
    },
    get: function (i, timeoutMs) {
      var it = usable()[i];
      if (!it) return Promise.resolve(null);
      if (it.status === 'ok') return Promise.resolve(it.entry);
      return new Promise(function (resolve) {
        var tm = setTimeout(function () { it.fail(); resolve(it.entry); }, timeoutMs == null ? 3000 : timeoutMs);
        it.promise.then(function () { clearTimeout(tm); resolve(it.status === 'ok' ? it.entry : null); });
      });
    },
    portrait: function () {
      if (!portraitItem) return Promise.resolve(null);
      return portraitItem.promise.then(function () { return portraitItem.status === 'ok' ? portraitItem.entry : null; });
    }
  };

  BDAY.cfg = { init: init };
  BDAY.t = t;
  BDAY.notes = {
    add: addNote,
    list: function () { return notesList.map(function (n) { return { key: n.key, text: n.text }; }); }
  };
})(window.BDAY = window.BDAY || {});
