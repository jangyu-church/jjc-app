/* 주간목회계획 불러오기: HWP · HWPX · 붙여넣은 표 → 주별 표 → 일정 목록. 모든 처리는 이 기기 안에서만 합니다. */
(function (root) {
  var Tpl = root.JTpl || (typeof require !== 'undefined' ? require('./templates.js') : null);

  /* ---------- 공통 ---------- */
  async function inflate(u8) {
    var ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(), r = ds.readable.getReader(), out = [], n = 0;
    w.write(u8).catch(function () {}); w.close().catch(function () {});
    try { for (;;) { var x = await r.read(); if (x.done) break; out.push(x.value); n += x.value.length; if (n > 60e6) throw new Error('too big'); } }
    catch (e) { if (!n) throw new Error('파일의 압축을 풀지 못했습니다.'); }
    var a = new Uint8Array(n), p = 0; out.forEach(function (c) { a.set(c, p); p += c.length; }); return a;
  }
  /* 병합된 칸을 펴서 [[칸글자…]…] 로 */
  function gridOf(cells) {
    var g = [];
    cells.forEach(function (c) {
      for (var r = 0; r < Math.min(c.rs || 1, 400); r++) for (var k = 0; k < Math.min(c.cs || 1, 60); k++) {
        (g[c.r + r] = g[c.r + r] || [])[c.c + k] = c.t.trim();
      }
    });
    for (var i = 0; i < g.length; i++) { g[i] = g[i] || []; for (var j = 0; j < g[i].length; j++) if (g[i][j] == null) g[i][j] = ''; }
    return g;
  }

  /* ---------- HWP (한글 5.x) ---------- */
  function cfb(buf) {
    var d = new DataView(buf), u = new Uint8Array(buf), ss = 1 << d.getUint16(30, true), ms = 1 << d.getUint16(32, true), END = 0xFFFFFFFA;
    var off = function (s) { return (s + 1) * ss; }, fat = [], i, s;
    var dif = []; for (i = 0; i < 109; i++) { s = d.getUint32(76 + i * 4, true); if (s < END) dif.push(s); }
    var nx = d.getUint32(68, true), guard = 0;
    while (nx < END && guard++ < 1000) { for (i = 0; i < ss / 4 - 1; i++) { s = d.getUint32(off(nx) + i * 4, true); if (s < END) dif.push(s); } nx = d.getUint32(off(nx) + ss - 4, true); }
    dif.forEach(function (f) { for (var k = 0; k < ss / 4; k++) fat.push(off(f) + k * 4 + 4 <= buf.byteLength ? d.getUint32(off(f) + k * 4, true) : 0xFFFFFFFF); });
    function chain(st, table, size, at, src) {
      var parts = [], seen = 0; while (st < END && seen++ < 1e6) { parts.push(src.subarray(at(st), at(st) + size)); st = table[st]; if (st === undefined) break; }
      var n = parts.reduce(function (a, b) { return a + b.length; }, 0), o = new Uint8Array(n), p = 0; parts.forEach(function (b) { o.set(b, p); p += b.length; }); return o;
    }
    var dir = chain(d.getUint32(48, true), fat, ss, off, u), dd = new DataView(dir.buffer), ents = [];
    for (i = 0; i + 128 <= dir.length; i += 128) {
      var nl = dd.getUint16(i + 64, true), nm = ''; for (var k = 0; k < nl / 2 - 1; k++) nm += String.fromCharCode(dd.getUint16(i + k * 2, true));
      ents.push({ name: nm, type: dir[i + 66], l: dd.getUint32(i + 68, true), r: dd.getUint32(i + 72, true), child: dd.getUint32(i + 76, true), start: dd.getUint32(i + 116, true), size: dd.getUint32(i + 120, true) });
    }
    var cut = d.getUint32(56, true), mini = chain(ents[0].start, fat, ss, off, u), mf = new DataView(chain(d.getUint32(60, true), fat, ss, off, u).buffer), mfat = [];
    for (i = 0; i + 4 <= mf.byteLength; i += 4) mfat.push(mf.getUint32(i, true));
    return {
      ents: ents,
      kids: function (e) { var o = []; (function go(n, dep) { if (n >= ents.length || dep > 500) return; go(ents[n].l, dep + 1); o.push(ents[n]); go(ents[n].r, dep + 1); })(e.child, 0); return o; },
      read: function (e) { return (e.size < cut ? chain(e.start, mfat, ms, function (x) { return x * ms; }, mini) : chain(e.start, fat, ss, off, u)).slice(0, e.size); }
    };
  }
  function hwpText(b) {
    var d = new DataView(b.buffer, b.byteOffset, b.byteLength), o = '';
    for (var i = 0; i + 1 < b.length; i += 2) {
      var c = d.getUint16(i, true);
      if (c === 10 || c === 13) o += '\n'; else if (c === 30 || c === 31) o += ' '; else if (c === 24) o += '-';
      else if (c === 9) { o += ' '; i += 14; } else if (c > 0 && c < 24) i += 14; else if (c >= 32) o += String.fromCharCode(c);
    }
    return o.replace(/\n$/, '');
  }
  async function readHwp(buf) {
    var f = cfb(buf), root0 = f.kids(f.ents[0]), fh = root0.find(function (e) { return e.name === 'FileHeader'; });
    if (!fh) throw new Error('한글(HWP) 파일이 아닌 것 같습니다.');
    var flag = f.read(fh)[36];
    if (flag & 2) throw new Error('암호가 걸린 한글 파일입니다. 암호를 풀고 다시 저장해 주세요.');
    if (flag & 4) throw new Error('배포용 한글 문서는 읽을 수 없습니다. 일반 문서로 저장해 주세요.');
    var body = root0.find(function (e) { return e.name === 'BodyText'; }), tables = [], text = '';
    var secs = f.kids(body).filter(function (e) { return /^Section\d+$/.test(e.name); }).sort(function (a, b) { return a.name.slice(7) - b.name.slice(7); });
    for (var s of secs) {
      var b = f.read(s); if (flag & 1) b = await inflate(b);
      var d = new DataView(b.buffer, b.byteOffset, b.byteLength), p = 0, st = [];
      while (p + 4 <= b.length) {
        var h = d.getUint32(p, true), tag = h & 1023, lv = (h >>> 10) & 1023, sz = h >>> 20; p += 4;
        if (sz === 4095) { sz = d.getUint32(p, true); p += 4; }
        var top = st[st.length - 1];
        while (top && lv <= top.lv) { if (top.cells.length) tables.push(gridOf(top.cells)); st.pop(); top = st[st.length - 1]; }
        if (tag === 71 && sz >= 4 && d.getUint32(p, true) === 0x74626C20) st.push({ lv: lv, cells: [], cur: null });
        else if (tag === 72 && top && lv === top.lv + 1 && sz >= 16) {
          top.cur = { t: '', c: d.getUint16(p + 8, true), r: d.getUint16(p + 10, true), cs: d.getUint16(p + 12, true), rs: d.getUint16(p + 14, true) }; top.cells.push(top.cur);
        } else if (tag === 67) {
          var t = hwpText(b.subarray(p, p + sz)); if (top && top.cur) top.cur.t += (top.cur.t ? '\n' : '') + t; else if (!top) text += t + '\n';
        }
        p += sz;
      }
      while (st.length) { var z = st.pop(); if (z.cells.length) tables.push(gridOf(z.cells)); }
    }
    return { tables: tables, text: text };
  }

  /* ---------- HWPX ---------- */
  async function unzip(buf, want) {
    var d = new DataView(buf), u = new Uint8Array(buf), e = buf.byteLength - 22, out = {};
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('파일이 손상된 것 같습니다.');
    var n = d.getUint16(e + 10, true), p = d.getUint32(e + 16, true);
    for (var i = 0; i < n; i++) {
      var m = d.getUint16(p + 10, true), cs = d.getUint32(p + 20, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), lo = d.getUint32(p + 42, true);
      var nm = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (!want.test(nm)) continue;
      var st = lo + 30 + d.getUint16(lo + 26, true) + d.getUint16(lo + 28, true), raw = u.slice(st, st + cs);
      out[nm] = new TextDecoder().decode(m === 8 ? await inflate(raw) : raw);
    }
    return out;
  }
  async function readHwpx(buf) {
    var fs = await unzip(buf, /^Contents\/section\d+\.xml$/i), names = Object.keys(fs).sort(function (a, b) { return a.match(/\d+/) - b.match(/\d+/); });
    if (!names.length) throw new Error('한글(HWPX) 파일이 아닌 것 같습니다.');
    var tables = [], text = '';
    names.forEach(function (n) {
      var x = new DOMParser().parseFromString(fs[n], 'application/xml'), all = function (el, k) { return Array.from(el.getElementsByTagNameNS('*', k)); };
      var near = function (el, k) { while ((el = el.parentNode) && el.localName !== k); return el; };
      var ptext = function (p) { return all(p, 't').filter(function (t) { return near(t, 'p') === p; }).map(function (t) { return Array.from(t.childNodes).map(function (c) { return c.nodeType === 3 ? c.data : c.localName === 'lineBreak' ? '\n' : ' '; }).join(''); }).join(''); };
      all(x, 'tbl').forEach(function (tb) {
        tables.push(gridOf(all(tb, 'tc').filter(function (c) { return near(c, 'tbl') === tb; }).map(function (c) {
          var a = Array.from(c.children).find(function (q) { return q.localName === 'cellAddr'; }), s = Array.from(c.children).find(function (q) { return q.localName === 'cellSpan'; });
          return { c: +a.getAttribute('colAddr'), r: +a.getAttribute('rowAddr'), cs: s ? +s.getAttribute('colSpan') : 1, rs: s ? +s.getAttribute('rowSpan') : 1, t: all(c, 'p').filter(function (q) { return near(q, 'tc') === c; }).map(ptext).join('\n') };
        })));
      });
      all(x, 'p').filter(function (q) { return !near(q, 'tbl'); }).forEach(function (q) { text += ptext(q) + '\n'; });
    });
    return { tables: tables, text: text };
  }

  /* ---------- 붙여넣기 (한글·엑셀 표) ---------- */
  function readPaste(html, plain) {
    if (html && /<table/i.test(html)) {
      var doc = new DOMParser().parseFromString(html, 'text/html'), tables = [];
      doc.querySelectorAll('table').forEach(function (tb) {
        var cells = [], used = {};
        Array.from(tb.rows).forEach(function (tr, r) {
          var c = 0; Array.from(tr.cells).forEach(function (td) {
            while (used[r + '_' + c]) c++;
            td.querySelectorAll('br').forEach(function (b) { b.replaceWith('\n'); }); td.querySelectorAll('p').forEach(function (b, i) { if (i) b.prepend('\n'); });
            for (var i = 0; i < td.rowSpan; i++) for (var k = 0; k < td.colSpan; k++) used[(r + i) + '_' + (c + k)] = 1;
            cells.push({ r: r, c: c, rs: td.rowSpan, cs: td.colSpan, t: td.textContent.replace(/[ \t\u00a0]+/g, ' ').replace(/ *\n\s*/g, '\n') }); c += td.colSpan;
          });
        });
        tables.push(gridOf(cells));
      });
      return { tables: tables, text: doc.body.textContent };
    }
    var rows = [], row = [], cell = '', q = false, s = String(plain || '').replace(/\r/g, '');
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (q) { if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"' && !cell) q = true; else if (ch === '\t') { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += ch;
    }
    row.push(cell); rows.push(row);
    return { tables: [rows], text: s };
  }

  /* ---------- 표 → 주별 계획 ---------- */
  var two = function (n) { return (n < 10 ? '0' : '') + n; }, WD = '일월화수목금토';
  function ymd(d) { return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function dt(s) { var p = String(s).split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
  function add(s, n) { var d = dt(s); d.setDate(d.getDate() + n); return ymd(d); }
  function diff(a, b) { return Math.round((dt(a) - dt(b)) / 864e5); }
  function mk(y, m, d) { var x = new Date(y, m - 1, d); return x.getMonth() === m - 1 ? ymd(x) : ''; }
  function yearOf(doc, name) { var m = (String(name || '') + '\n' + doc.text + '\n' + (doc.tables[0] || []).slice(0, 2).join(' ')).match(/(20\d\d)\s*년?/); return m ? +m[1] : 0; }
  function weeksOf(doc, year) {
    var col = null, month = 0, out = [];
    doc.tables.forEach(function (g) {
      g.forEach(function (r) {
        var j = r.map(function (x) { return String(x).replace(/\s/g, ''); });
        if (j.indexOf('월') > -1 && j.some(function (x) { return /^주일|^날짜|^일$/.test(x); })) {
          var f = function (re, not) { for (var i = 0; i < j.length; i++) if (re.test(j[i]) && !(not && not.test(j[i]))) return i; return -1; };
          col = { m: j.indexOf('월'), d: f(/^주일$|^날짜|^일$/), ch: f(/교회력|절기/), ev: f(/행사|사업|계획/), pm: f(/오후/), org: f(/기관|비고|담당/) }; return;
        }
        if (!col) return;
        var mm = parseInt(j[col.m], 10), day = parseInt(String(j[col.d]).replace(/^.*[.\/월]/, ''), 10);
        if (mm >= 1 && mm <= 12) month = mm; if (!month || !(day >= 1 && day <= 31)) return;
        var date = mk(year, month, day), get = function (i) { return i < 0 ? '' : String(r[i] || '').replace(/사순설/g, '사순절').replace(/둘재주일/g, '둘째주일').trim(); };
        if (!date) return;
        out.push({ date: date, church: get(col.ch).replace(/\s*\n\s*/g, ' '), main: get(col.ev), pm: get(col.pm).replace(/\n/g, ' '), org: get(col.org), warn: dt(date).getDay() ? '주일이 아닌 날짜(' + WD[dt(date).getDay()] + ')' : '' });
      });
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }

  /* ---------- 칸 글자 → 일정들 ---------- */
  var D = '(?:(\\d{1,2})\\s*월\\s*)?(\\d{1,2})(?:\\s*일\\s*(?:\\(\\s*(주일|[월화수목금토일])\\s*\\))?|\\s*\\(\\s*(주일|[월화수목금토일])\\s*\\))';
  var RE = new RegExp('[\\[(]?\\s*' + D + '(?:\\s*[~∼～–-]\\s*' + D + ')?(?:\\s*[\\])])?');
  function split(text) {
    var out = [];
    String(text).split('\n').forEach(function (line) {
      var pair = { '(': ')', '[': ']', '‘': '’', '“': '”' }, cur = '', i = 0;
      while (i < line.length) {
        var ch = line[i], end = pair[ch] ? close(line, i, ch, pair[ch]) : -1;
        if (end > 0) { cur += line.slice(i, end + 1); i = end + 1; continue; }
        if (ch === ',' || ch === '，' || ch === ';' || (ch === '.' && /[가-힣\])]/.test(line[i - 1] || '') && /\s/.test(line[i + 1] || ''))) { out.push(cur); cur = ''; } else cur += ch;
        i++;
      }
      out.push(cur);
    });
    /* '시무식 7일(목) 업드림 기도회' 처럼 날짜 뒤에 다른 행사가 이어지면 나눔 */
    var res = [];
    out.forEach(function (s) {
      s = s.trim().replace(/^[-·•*○●]\s*/, '');
      for (var g = 0; g < 12 && s; g++) {
        var m = s.match(RE); if (!m) break;
        var head = s.slice(0, m.index).trim(), tail = s.slice(m.index + m[0].length), bal = m[0];
        var more = tail.match(/^\s*[\[(]/) && tail.match(RE); if (more && more.index < 3) { bal += tail.slice(0, more.index + more[0].length); tail = tail.slice(more.index + more[0].length); }
        if (head && /^\s+[가-힣A-Za-z‘“]/.test(tail)) { res.push(s.slice(0, m.index) + bal); s = tail.trim(); } else break;
      }
      if (s) { var h = s.match(/^(.+?)\s+((설날|추석)\s*\d.*)$/); if (h) { res.push(h[1]); res.push(h[2]); } else res.push(s); }
    });
    return res.filter(function (x) { return /[가-힣A-Za-z]/.test(x); });
  }
  function close(s, i, a, b) { for (var d = 0, k = i; k < s.length; k++) { if (s[k] === a) d++; else if (s[k] === b && !--d) return k; } return -1; }
  function parseItem(s, wk) {
    var y = +wk.date.slice(0, 4), m0 = +wk.date.slice(5, 7), ms = [], rest = s, m, warn = [], fix = '';
    while ((m = rest.match(RE)) && ms.length < 3) { ms.push(m); rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length); }
    var pick = ms.find(function (x) { return x[6]; }) || ms[0], date = wk.date, end = '';
    function one(mon, day, wd) {
      var c = mk(y, mon ? +mon : m0, +day);
      if (!mon) { var near = [m0 - 1, m0, m0 + 1].map(function (q) { return mk(q < 1 ? y - 1 : q > 12 ? y + 1 : y, (q + 11) % 12 + 1, +day); }).filter(Boolean).sort(function (a, b) { return Math.abs(diff(a, wk.date)) - Math.abs(diff(b, wk.date)); }); if (wd && dayOk(near[0], wd)) c = near[0]; else if (!c) c = near[0]; }
      if (c && wd && !dayOk(c, wd)) warn.push((+c.slice(5, 7)) + '월 ' + (+c.slice(8)) + '일은 ' + WD[dt(c).getDay()] + '요일인데 계획표에는 (' + wd + ')로 적혀 있습니다');
      if (c && wd && !dayOk(c, wd) && !fix) for (var q = 1; q < 4 && !fix; q++) [-q, q].forEach(function (n) { if (!fix && dayOk(add(c, n), wd)) fix = add(c, n); });
      return c;
    }
    if (pick) { date = one(pick[1], pick[2], pick[3] || pick[4]) || wk.date; if (pick[6]) end = one(pick[5] || pick[1], pick[6], pick[7] || pick[8]) || ''; if (end && end <= date) end = ''; }
    var title = tidy(rest);
    return { date: date, end: end, title: title, warn: warn.join(' · '), fix: fix, dated: !!pick };
  }
  function dayOk(d, wd) { return WD[dt(d).getDay()] === (wd === '주일' ? '일' : wd); }
  function tidy(t) {
    t = t.replace(/\(\s*\)|\[\s*\]/g, '').replace(/재정 엡/g, '재정 앱').replace(/\s+/g, ' ').trim();
    ['()', '[]'].forEach(function (p) { while (t.split(p[0]).length > t.split(p[1]).length) t = t.replace(p[0], ' · '); while (t.split(p[1]).length > t.split(p[0]).length) t = t.replace(p[1], ''); });
    return t.replace(/\s*·\s*·\s*/g, ' · ').replace(/^[·\s,]+|[·\s,]+$/g, '').trim();
  }
  var FEAST = /(종려주일|부활주일|성령강림주일|맥추감사주일|추수감사주일|어버이주일|종교개혁주일|대림절 첫째주일)/;
  function itemsOf(weeks) {
    var out = [];
    weeks.forEach(function (w) {
      var push = function (o) { if (!o.title || out.some(function (x) { return x.date === o.date && norm(x.title) === norm(o.title); })) return; o.type = o.type || Tpl.typeOf(o.title); o.owner = Tpl.base[o.type].owner; o.week = w.date; o.use = o.use !== false; if (o.type === 'camp' && o.dated === false) o.warn = '계획표에 날짜가 없어 주일로 넣었습니다. 날짜를 확인해 주세요'; if (o.type === 'ref') o.fix = ''; o.cal = o.type !== 'ref' && o.type !== 'notice'; out.push(o); };
      var f = w.church.match(FEAST); if (f) push({ date: w.date, end: '', time: '', title: f[1], type: 'feast', warn: '' });
      split(w.main).forEach(function (s) { var o = parseItem(s, w); o.time = ''; push(o); });
      split(w.pm).forEach(function (s) { var o = parseItem(s, w); o.time = o.dated ? '' : '14:00'; push(o); });
      split(w.org).forEach(function (s) { if (!/(모집|광고|준비|시작|모임|정기회|대회|나들이|강습회|안내|조사|취합)/.test(s)) return; var o = parseItem(s.replace(/[‘’“”"]/g, ''), w); o.time = ''; o.use = false; o.memo = '계획표의 비고 칸에서 가져옴'; push(o); });
    });
    return out;
  }
  function norm(t) { return String(t).replace(/[^가-힣A-Za-z0-9]/g, '').toLowerCase(); }

  /* ---------- 준비 단계 만들기 ---------- */
  var uid = function () { return Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7); };
  function stepsFor(item, tpl, today) {
    var list = (tpl && tpl.steps) || [], left = diff(item.date, today), max = list.reduce(function (m, s) { return Math.max(m, s[0]); }, 0);
    return list.map(function (s) {
      var n = s[0]; if (n > 0 && left >= 0 && max > left) n = Math.round(n * left / max);   // 남은 날이 모자라면 그 안에 고르게 나눔
      return { id: 's' + uid(), itemId: item.id, text: s[1], due: add(n < 0 && item.end ? item.end : item.date, -n), owner: '', done: false, doneAt: '', doneBy: '' };
    });
  }

  async function readFile(file) {
    var buf = await file.arrayBuffer(), h = new Uint8Array(buf.slice(0, 4));
    if (h[0] === 0xD0 && h[1] === 0xCF) return readHwp(buf);
    if (h[0] === 0x50 && h[1] === 0x4B) return readHwpx(buf);
    throw new Error('한글 파일(.hwp, .hwpx)만 읽을 수 있습니다. 다른 파일이면 표를 복사해서 붙여넣어 주세요.');
  }
  root.JPlan = { readFile: readFile, readHwp: readHwp, readHwpx: readHwpx, readPaste: readPaste, yearOf: yearOf, weeksOf: weeksOf, itemsOf: itemsOf, split: split, parseItem: parseItem, stepsFor: stepsFor, uid: uid, norm: norm, ymd: ymd, dt: dt, add: add, diff: diff, WD: WD };
  if (typeof module !== 'undefined') module.exports = root.JPlan;
})(typeof window !== 'undefined' ? window : globalThis);
