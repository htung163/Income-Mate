/* Sổ Thu Chi — app */
(function () {
  'use strict';
  var P = window.ThuChiParse;
  var $ = function (id) { return document.getElementById(id); };
  var LS = { cfg: 'tc_cfg', rows: 'tc_rows', pend: 'tc_pending' };

  /* ---------------- Lưu trữ cục bộ ---------------- */
  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* hết chỗ */ } }

  var cfg = load(LS.cfg, null);              // {url, key} | {demo:true}
  var rows = load(LS.rows, []);              // [{id, ts, note, amount, cat}]
  var pend = load(LS.pend, { add: [], del: [] });
  function persist() { save(LS.rows, rows); save(LS.pend, pend); }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /* ---------------- Định dạng ---------------- */
  var NF = new Intl.NumberFormat('vi-VN');
  function money(v, signed) { var s = NF.format(Math.abs(v)) + ' đ'; return signed ? (v > 0 ? '+' : v < 0 ? '−' : '') + s : s; }
  function short(v) {
    var a = Math.abs(v), s;
    if (a >= 1e9) s = trim(a / 1e9) + ' tỷ';
    else if (a >= 1e6) s = trim(a / 1e6) + 'tr';
    else if (a >= 1e3) s = trim(a / 1e3) + 'k';
    else s = String(a);
    return (v < 0 ? '−' : '') + s;
  }
  function trim(x) { return (Math.round(x * 10) / 10).toString().replace('.', ','); }
  var WD = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayLabel(d) {
    var t = new Date(), y = new Date(Date.now() - 864e5);
    if (dayKey(d) === dayKey(t)) return 'Hôm nay';
    if (dayKey(d) === dayKey(y)) return 'Hôm qua';
    return WD[d.getDay()] + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + (d.getFullYear() !== t.getFullYear() ? '/' + d.getFullYear() : '');
  }
  function hhmm(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------------- Đồng bộ với Google ---------------- */
  var syncing = false, again = false, inflight = {};
  function api(body) {
    body.k = cfg.key;
    return fetch(cfg.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { if (!r.ok) throw new Error('Lỗi máy chủ ' + r.status); return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'Lỗi không rõ'); return j; });
  }

  function setSync(state, text) {
    var el = $('sync'); el.className = 'sync ' + state; el.querySelector('span').textContent = text;
  }
  function syncLabel() {
    if (!cfg) return setSync('', 'Chưa kết nối');
    if (cfg.demo) return setSync('', 'Dùng thử');
    var n = pend.add.length + pend.del.length;
    if (n) setSync('wait', n + ' chờ gửi'); else setSync('ok', 'Đã lưu');
  }

  function sync() {
    if (!cfg || cfg.demo) return Promise.resolve();
    if (syncing) { again = true; return Promise.resolve(); } // đang gửi dở → gửi tiếp ngay sau đó
    if (!navigator.onLine) { syncLabel(); return Promise.resolve(); }
    syncing = true; setSync('wait', 'Đang đồng bộ…');
    var adds = pend.add.slice(), dels = pend.del.slice();
    inflight = {}; adds.forEach(function (x) { inflight[x.id] = 1; });
    var p = Promise.resolve();
    if (adds.length) p = p.then(function () { return api({ a: 'add', entries: adds }); })
      .then(function () { var ids = {}; adds.forEach(function (x) { ids[x.id] = 1; }); pend.add = pend.add.filter(function (x) { return !ids[x.id]; }); persist(); });
    if (dels.length) p = p.then(function () { return api({ a: 'del', ids: dels }); })
      .then(function () { pend.del = pend.del.filter(function (id) { return dels.indexOf(id) < 0; }); persist(); });
    return p.then(function () { return api({ a: 'list' }); })
      .then(function (j) {
        var gone = {}; pend.del.forEach(function (id) { gone[id] = 1; });
        var server = j.rows.filter(function (x) { return !gone[x.id]; });
        var have = {}; server.forEach(function (x) { have[x.id] = 1; });
        rows = server.concat(pend.add.filter(function (x) { return !have[x.id]; }));
        persist(); syncing = false; syncLabel(); render();
        if (again) { again = false; return sync(); }
      })
      .catch(function (e) { syncing = false; again = false; setSync('err', 'Lỗi: bấm để thử lại'); console.warn(e); });
  }

  /* ---------------- Thêm / xóa ---------------- */
  function addEntry(x) {
    x.id = uid();
    rows.push(x);
    if (cfg && !cfg.demo) pend.add.push(x);
    persist(); render(); syncLabel(); sync();
    return x;
  }
  function removeEntry(id) {
    rows = rows.filter(function (x) { return x.id !== id; });
    var wasPending = pend.add.some(function (x) { return x.id === id; });
    pend.add = pend.add.filter(function (x) { return x.id !== id; });
    if ((!wasPending || inflight[id]) && cfg && !cfg.demo) pend.del.push(id); // đang gửi dở thì cũng phải xóa trên máy chủ
    persist(); render(); syncLabel(); sync();
  }

  /* ---------------- Tab Nhập ---------------- */
  var mode = 'chi', parsed = null, catOverride = null, dateOverride = null;

  $('type').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    mode = b.dataset.v;
    [].forEach.call(this.children, function (c) { c.classList.toggle('on', c === b); });
    catOverride = null; updatePreview(); $('text').focus();
  });
  $('text').addEventListener('input', function () { if (!this.value) { catOverride = null; dateOverride = null; } updatePreview(); });

  function updatePreview() {
    var t = $('text').value.trim();
    var box = $('preview');
    parsed = t ? P.parseEntry(t, mode) : null;
    $('save').disabled = !(parsed && parsed.ok);
    if (!t) { box.innerHTML = '<span class="small">Gõ số tiền và lý do, VD: <b>45k ăn sáng</b>, <b>+15tr lương</b>, <b>hôm qua 50k xăng</b></span>'; return; }
    if (!parsed.ok) { box.innerHTML = '<span class="small">' + esc(parsed.error) + '</span>'; return; }
    if (catOverride) parsed.cat = catOverride;
    if (dateOverride) parsed.ts = dateOverride;
    var inc = parsed.amount > 0;
    var cats = P.CATEGORIES[inc ? 'thu' : 'chi'].slice();
    if (cats.indexOf(parsed.cat) < 0) cats.unshift(parsed.cat);
    var d = new Date(parsed.ts);
    var local = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + hhmm(d);
    box.innerHTML =
      '<span class="chip"><strong class="' + (inc ? 'pos' : 'neg') + '">' + money(parsed.amount, true) + '</strong></span>' +
      '<label class="chip">🏷 <select id="pCat">' + cats.map(function (c) { return '<option' + (c === parsed.cat ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label class="chip">📅 <input type="datetime-local" id="pDate" value="' + local + '"></label>';
    $('pCat').onchange = function () { catOverride = this.value; updatePreview(); };
    $('pDate').onchange = function () { var v = new Date(this.value); if (!isNaN(v)) { dateOverride = v.getTime(); updatePreview(); } };
  }

  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!parsed || !parsed.ok) return;
    if (!cfg) { openSettings(); return; }
    var x = addEntry({ ts: parsed.ts, note: parsed.note, amount: parsed.amount, cat: parsed.cat });
    $('text').value = ''; catOverride = null; dateOverride = null; updatePreview();
    toast('Đã lưu ' + money(x.amount, true) + ' · ' + x.note, function () { removeEntry(x.id); });
  });

  function renderHints() {
    var since = Date.now() - 90 * 864e5, count = {};
    rows.forEach(function (x) {
      if (x.ts < since) return;
      var k = x.note.toLowerCase() + '|' + x.amount;
      count[k] = count[k] || { n: 0, x: x }; count[k].n++;
    });
    var top = Object.keys(count).map(function (k) { return count[k]; }).filter(function (c) { return c.n >= 2; })
      .sort(function (a, b) { return b.n - a.n; }).slice(0, 6);
    $('hints').innerHTML = top.map(function (c) {
      var txt = (c.x.amount > 0 ? '+' : '-') + short(c.x.amount).replace('−', '') + ' ' + c.x.note;
      return '<button class="chip" data-t="' + esc(txt) + '">' + esc(c.x.note) + ' · ' + short(Math.abs(c.x.amount)) + '</button>';
    }).join('');
  }
  $('hints').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    $('text').value = b.dataset.t; updatePreview(); $('text').focus();
  });

  function sum(list) {
    var t = 0, c = 0; list.forEach(function (x) { if (x.amount > 0) t += x.amount; else c -= x.amount; });
    return { thu: t, chi: c, net: t - c };
  }

  function renderAdd() {
    var now = new Date(), y = now.getFullYear(), m = now.getMonth();
    var s = sum(rows.filter(function (x) { var d = new Date(x.ts); return d.getFullYear() === y && d.getMonth() === m; }));
    $('mLabel').textContent = 'Tháng ' + (m + 1) + '/' + y + ' · ' + (s.net >= 0 ? 'đang lãi' : 'đang lỗ');
    $('mNet').textContent = money(s.net, true);
    $('mNet').className = 'hero ' + (s.net >= 0 ? 'pos' : 'neg');
    $('mThu').textContent = money(s.thu); $('mChi').textContent = money(s.chi);
    var recent = rows.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 20);
    $('recent').innerHTML = listHtml(recent, 'Chưa có khoản nào. Gõ thử “45k ăn sáng” rồi bấm Lưu.');
    renderHints();
  }

  function listHtml(list, emptyMsg) {
    if (!list.length) return '<div class="empty">' + emptyMsg + '</div>';
    var pendIds = {}; pend.add.forEach(function (x) { pendIds[x.id] = 1; });
    var html = '', cur = null, groups = {};
    list.forEach(function (x) { var k = dayKey(new Date(x.ts)); groups[k] = (groups[k] || 0) + x.amount; });
    list.forEach(function (x) {
      var d = new Date(x.ts), k = dayKey(d);
      if (k !== cur) {
        cur = k;
        html += '<div class="day"><span>' + dayLabel(d) + '</span><span>' + money(groups[k], true) + '</span></div>';
      }
      html += '<div class="row' + (pendIds[x.id] ? ' pending' : '') + '"><div class="txt"><div class="note">' + esc(x.note) + '</div>' +
        '<div class="meta">' + esc(x.cat) + ' · ' + hhmm(d) + '</div></div>' +
        '<div class="amt ' + (x.amount > 0 ? 'pos' : 'neg') + '">' + money(x.amount, true) + '</div>' +
        '<button class="del" data-id="' + esc(x.id) + '" aria-label="Xóa">×</button></div>';
    });
    return html;
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('.del'); if (!b) return;
    var x = rows.filter(function (r) { return r.id === b.dataset.id; })[0]; if (!x) return;
    if (confirm('Xóa khoản "' + x.note + '" ' + money(x.amount, true) + '?')) removeEntry(x.id);
  });

  /* ---------------- Tab Báo cáo ---------------- */
  var pmode = 'month', anchor = new Date();

  $('pmode').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    pmode = b.dataset.v;
    [].forEach.call(this.children, function (c) { c.classList.toggle('on', c === b); });
    renderReport();
  });
  $('prev').onclick = function () { shift(-1); };
  $('next').onclick = function () { shift(1); };
  function shift(n, silent) {
    var y = anchor.getFullYear(), m = anchor.getMonth();
    if (pmode === 'month') anchor = new Date(y, m + n, 1);
    else if (pmode === 'quarter') anchor = new Date(y, m + 3 * n, 1);
    else anchor = new Date(y + n, m, 1);
    if (!silent) renderReport();
  }

  function periodRange() {
    var y = anchor.getFullYear(), m = anchor.getMonth();
    if (pmode === 'month') return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1), label: 'Tháng ' + (m + 1) + '/' + y };
    if (pmode === 'quarter') { var q = Math.floor(m / 3); return { from: new Date(y, q * 3, 1), to: new Date(y, q * 3 + 3, 1), label: 'Quý ' + (q + 1) + '/' + y }; }
    return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), label: 'Năm ' + y };
  }

  var catFilter = null; // {name, inc} khi đang xem 1 nhóm

  function inRange(r) { return function (x) { return x.ts >= r.from.getTime() && x.ts < r.to.getTime(); }; }
  function prevRange() {
    var keep = anchor; shift(-1, true); var r = periodRange(); anchor = keep; return r;
  }
  function makeBuckets(r, list) {
    var buckets = [];
    if (pmode === 'month') {
      var days = new Date(r.from.getFullYear(), r.from.getMonth() + 1, 0).getDate();
      for (var i = 1; i <= days; i++) buckets.push({ label: String(i), full: i + '/' + (r.from.getMonth() + 1), thu: 0, chi: 0, n: 0 });
      list.forEach(function (x) { var b = buckets[new Date(x.ts).getDate() - 1]; b.n++; if (x.amount > 0) b.thu += x.amount; else b.chi -= x.amount; });
    } else {
      var m0 = r.from.getMonth(), n = pmode === 'quarter' ? 3 : 12;
      for (var j = 0; j < n; j++) buckets.push({ label: 'T' + (m0 + j + 1), full: 'Tháng ' + (m0 + j + 1) + '/' + r.from.getFullYear(), thu: 0, chi: 0, n: 0 });
      list.forEach(function (x) { var b = buckets[new Date(x.ts).getMonth() - m0]; b.n++; if (x.amount > 0) b.thu += x.amount; else b.chi -= x.amount; });
    }
    return buckets;
  }
  function groupRows(list, keyFn, total, cls, clickable) {
    var g = {}, cnt = {};
    list.forEach(function (x) { var k = keyFn(x); g[k] = (g[k] || 0) + Math.abs(x.amount); cnt[k] = (cnt[k] || 0) + 1; });
    var keys = Object.keys(g).sort(function (a, b) { return g[b] - g[a]; });
    var max = keys.length ? g[keys[0]] : 1;
    return { n: keys.length, html: keys.map(function (k) {
      var tag = clickable ? 'button' : 'div';
      return '<' + tag + ' class="cat"' + (clickable ? ' data-cat="' + esc(k) + '" data-inc="' + clickable + '"' : '') + '><span>' + esc(k) +
        ' <span class="muted small">' + (clickable ? Math.round(g[k] / total * 100) + '%' : cnt[k] + ' lần') + '</span></span><span class="v">' + money(g[k]) + '</span>' +
        '<div class="bar ' + cls + '"><span style="width:' + Math.max(2, g[k] / max * 100) + '%"></span></div></' + tag + '>';
    }).join('') };
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button.cat'); if (!b) return;
    catFilter = { name: b.dataset.cat, inc: b.dataset.inc === 'in' };
    renderReport(); window.scrollTo(0, 0);
  });
  $('catBack').onclick = function () { catFilter = null; renderReport(); };

  function renderReport() {
    var r = periodRange();
    $('pLabel').textContent = r.label;
    var all = rows.filter(inRange(r)).sort(function (a, b) { return b.ts - a.ts; });
    var cf = catFilter;
    $('catBar').classList.toggle('hide', !cf);

    if (!cf) {
      var s = sum(all);
      $('rThuK').textContent = 'Tiền vào'; $('rThu').textContent = money(s.thu); $('rThu').className = 'v pos';
      $('rChiK').textContent = 'Tiền ra'; $('rChi').textContent = money(s.chi); $('rChi').className = 'v neg';
      $('rNetK').textContent = s.net >= 0 ? 'Lãi' : 'Lỗ';
      $('rNet').textContent = money(s.net, true); $('rNet').className = 'v ' + (s.net >= 0 ? 'pos' : 'neg');
      drawChart(makeBuckets(r, all), null);

      var out = groupRows(all.filter(function (x) { return x.amount < 0; }), function (x) { return x.cat; }, s.chi, '', 'out');
      $('catsTitle').textContent = 'Tiền ra theo nhóm · chạm để xem chi tiết';
      $('catsCard').classList.toggle('hide', !out.n); $('cats').innerHTML = out.html;
      var inn = groupRows(all.filter(function (x) { return x.amount > 0; }), function (x) { return x.cat; }, s.thu, 'in', 'in');
      $('catsInCard').classList.toggle('hide', !inn.n); $('catsIn').innerHTML = inn.html;
      $('detail').innerHTML = listHtml(all, 'Không có khoản nào trong ' + r.label.toLowerCase() + '.');
      return;
    }

    // ----- Báo cáo 1 nhóm -----
    var pick = function (x) { return x.cat === cf.name && (x.amount > 0) === cf.inc; };
    var list = all.filter(pick);
    var total = list.reduce(function (t, x) { return t + Math.abs(x.amount); }, 0);
    var prev = rows.filter(inRange(prevRange())).filter(pick).reduce(function (t, x) { return t + Math.abs(x.amount); }, 0);
    var periodTotal = all.filter(function (x) { return (x.amount > 0) === cf.inc; }).reduce(function (t, x) { return t + Math.abs(x.amount); }, 0);
    $('catName').textContent = cf.name;
    $('rThuK').innerHTML = 'Tổng ' + (cf.inc ? 'tiền vào' : 'tiền ra') + (periodTotal ? ' <span class="sub">· ' + Math.round(total / periodTotal * 100) + '% của kỳ</span>' : '');
    $('rThu').textContent = money(total); $('rThu').className = 'v ' + (cf.inc ? 'pos' : 'neg');
    $('rChiK').textContent = 'Số lần · trung bình';
    $('rChi').textContent = list.length + ' lần' + (list.length ? ' · ' + money(Math.round(total / list.length)) : ''); $('rChi').className = 'v';
    $('rNetK').textContent = 'So với kỳ trước';
    var diff = total - prev, pct = prev ? Math.round(diff / prev * 100) : null;
    $('rNet').textContent = prev || total ? (diff >= 0 ? '+' : '−') + NF.format(Math.abs(diff)) + ' đ' + (pct !== null ? ' (' + (pct >= 0 ? '+' : '') + pct + '%)' : '') : '—';
    // tiền ra tăng là xấu (đỏ), tiền vào tăng là tốt (xanh)
    $('rNet').className = 'v ' + (diff === 0 ? '' : ((diff > 0) === cf.inc ? 'pos' : 'neg'));
    drawChart(makeBuckets(r, list), cf.inc ? 'thu' : 'chi');

    var notes = groupRows(list, function (x) { return x.note.toLowerCase(); }, total, cf.inc ? 'in' : '', false);
    $('catsTitle').textContent = 'Theo lý do';
    $('catsCard').classList.toggle('hide', !notes.n); $('cats').innerHTML = notes.html;
    $('catsInCard').classList.add('hide');
    $('detail').innerHTML = listHtml(list, 'Không có khoản nào của nhóm “' + esc(cf.name) + '” trong ' + r.label.toLowerCase() + '.');
  }

  function drawChart(buckets, single) {
    var box = $('chart'), tip = $('tip');
    var W = Math.max(280, box.clientWidth || 320), H = 170, L = 40, R = 4, T = 10, B = 22;
    var nets = buckets.map(function (b) { return single ? b[single] : b.thu - b.chi; });
    var posColor = single === 'chi' ? '--neg' : '--pos';
    $('legend').innerHTML = single
      ? '<span><i style="background:var(' + posColor + ')"></i>' + (single === 'chi' ? 'Tiền ra' : 'Tiền vào') + ' ' + (pmode === 'month' ? 'theo ngày' : 'theo tháng') + '</span>'
      : '<span><i style="background:var(--pos)"></i>Lãi</span><span><i style="background:var(--neg)"></i>Lỗ</span><span>' + (pmode === 'month' ? 'theo ngày' : 'theo tháng') + '</span>';
    var hi = Math.max(0, Math.max.apply(null, nets)), lo = Math.min(0, Math.min.apply(null, nets));
    if (hi === 0 && lo === 0) hi = 1;
    var y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var step = (W - L - R) / buckets.length, bw = Math.max(3, Math.min(26, step * 0.62));
    var y0 = y(0);
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Biểu đồ lãi lỗ">';
    // lưới & nhãn trục
    [hi, 0, lo].filter(function (v, i, a) { return a.indexOf(v) === i && !(v === 1 && hi === 1 && lo === 0); }).forEach(function (v) {
      svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="var(' + (v === 0 ? '--axis' : '--line') + ')" stroke-width="1"/>';
      svg += '<text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + (v === 0 ? '0' : short(v)) + '</text>';
    });
    var every = buckets.length > 12 ? 5 : 1;
    buckets.forEach(function (b, i) {
      var cx = L + step * i + step / 2, net = nets[i];
      if (net !== 0) {
        var yv = y(net), h = Math.abs(yv - y0), rr = Math.min(4, h, bw / 2), x0 = cx - bw / 2, x1 = cx + bw / 2, d;
        if (net > 0) d = 'M' + x0 + ',' + y0 + 'V' + (yv + rr) + 'Q' + x0 + ',' + yv + ' ' + (x0 + rr) + ',' + yv + 'H' + (x1 - rr) + 'Q' + x1 + ',' + yv + ' ' + x1 + ',' + (yv + rr) + 'V' + y0 + 'Z';
        else d = 'M' + x0 + ',' + y0 + 'V' + (yv - rr) + 'Q' + x0 + ',' + yv + ' ' + (x0 + rr) + ',' + yv + 'H' + (x1 - rr) + 'Q' + x1 + ',' + yv + ' ' + x1 + ',' + (yv - rr) + 'V' + y0 + 'Z';
        svg += '<path d="' + d + '" fill="var(' + (net > 0 ? posColor : '--neg') + ')"/>';
      }
      if (i % every === 0 || (every > 1 && i === buckets.length - 1 && i % every > 2)) svg += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + b.label + '</text>';
      svg += '<rect data-i="' + i + '" x="' + (L + step * i) + '" y="0" width="' + step + '" height="' + H + '" fill="transparent"/>';
    });
    svg += '</svg>';
    box.innerHTML = svg; box.appendChild(tip);

    var s = box.querySelector('svg');
    function show(e) {
      var t = e.target.closest('rect[data-i]'); if (!t) return hide();
      var b = buckets[+t.dataset.i], rect = s.getBoundingClientRect(), k = rect.width / W;
      var net = nets[+t.dataset.i];
      tip.innerHTML = single
        ? '<b>' + b.full + '</b>' + money(net) + '<br>' + b.n + ' lần'
        : '<b>' + b.full + '</b>Vào: ' + money(b.thu) + '<br>Ra: ' + money(b.chi) + '<br>' + (net >= 0 ? 'Lãi: ' : 'Lỗ: ') + money(Math.abs(net));
      var cx = (L + step * (+t.dataset.i) + step / 2) * k;
      tip.style.left = Math.min(Math.max(cx, 70), rect.width - 70) + 'px';
      tip.style.top = (Math.min(y(net), y0) * k - 6) + 'px';
      tip.style.display = 'block';
    }
    function hide() { tip.style.display = 'none'; }
    s.addEventListener('pointermove', show); s.addEventListener('pointerdown', show); s.addEventListener('pointerleave', hide);
  }

  /* ---------------- Tabs, toast, cài đặt ---------------- */
  var tab = 'add';
  document.querySelector('nav.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    tab = b.dataset.tab;
    [].forEach.call(this.children, function (c) { c.classList.toggle('on', c === b); });
    $('tab-add').classList.toggle('hide', tab !== 'add');
    $('tab-report').classList.toggle('hide', tab !== 'report');
    if (tab === 'report') { anchor = new Date(); catFilter = null; renderReport(); }
    window.scrollTo(0, 0);
  });

  function render() { renderAdd(); if (tab === 'report') renderReport(); }

  var toastTimer, toastUndo;
  function toast(msg, undo) {
    $('toastMsg').textContent = msg; toastUndo = undo;
    $('toastUndo').style.display = undo ? '' : 'none';
    $('toast').classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { $('toast').classList.remove('show'); }, 5000);
  }
  $('toastUndo').onclick = function () { if (toastUndo) toastUndo(); $('toast').classList.remove('show'); };

  function openSettings() {
    var connected = cfg && !cfg.demo;
    $('cUrl').value = connected ? cfg.url : ''; $('cKey').value = connected ? cfg.key : '';
    $('cErr').textContent = '';
    $('connectedBox').classList.toggle('hide', !connected);
    $('setTitle').textContent = connected ? 'Cài đặt' : 'Kết nối dữ liệu';
    $('closeSettings').classList.toggle('hide', !cfg);
    $('demoBtn').classList.toggle('hide', !!connected);
    $('settings').classList.add('show');
  }
  $('openSettings').onclick = openSettings;
  $('closeSettings').onclick = function () { $('settings').classList.remove('show'); };
  $('sync').onclick = function () { if (!cfg) openSettings(); else sync(); };

  // Đọc "mã kết nối" (URL#MÃ) hoặc "link kết nối" (…#c=URL%23MÃ)
  function parseCode(text) {
    text = String(text || '').trim();
    var c = text.match(/[#&?]c=([^&\s]+)/);
    if (c) { try { text = decodeURIComponent(c[1]); } catch (e) { /* bỏ qua */ } }
    var m = text.match(/(https:\/\/script\.google\.com\/[^#\s]+\/exec)#([A-Z0-9]+)/i);
    return m ? { url: m[1], key: m[2].toUpperCase() } : null;
  }

  function connect(url, key) {
    if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url)) { $('cErr').textContent = 'Địa chỉ phải bắt đầu bằng https://script.google.com/…'; return; }
    if (!key) { $('cErr').textContent = 'Thiếu mã bí mật.'; return; }
    $('cErr').textContent = 'Đang kết nối…'; $('cSave').disabled = $('cPaste').disabled = true;
    var wasDemo = cfg && cfg.demo, old = cfg;
    cfg = { url: url, key: key };
    api({ a: 'ping' }).then(function () {
      if (wasDemo || (old && old.url !== url)) { rows = []; pend = { add: [], del: [] }; } // đổi kho dữ liệu → bỏ dữ liệu cũ trên máy
      save(LS.cfg, cfg); persist();
      $('settings').classList.remove('show'); $('cSave').disabled = $('cPaste').disabled = false;
      toast('Đã kết nối. Đang tải dữ liệu…'); sync();
    }).catch(function (e) {
      cfg = old; $('cSave').disabled = $('cPaste').disabled = false;
      $('settings').classList.add('show');
      $('cErr').textContent = 'Không kết nối được: ' + (/fetch|network|load/i.test(e.message) ? 'kiểm tra mạng, hoặc địa chỉ Web app chưa đúng / chưa để "Bất kỳ ai".' : e.message);
    });
  }

  $('cSave').onclick = function () {
    var c = parseCode($('cUrl').value);
    if (c) connect(c.url, c.key); else connect($('cUrl').value.trim(), $('cKey').value.trim().toUpperCase());
  };

  // Một chạm: đọc mã/link đã copy rồi kết nối luôn
  $('cPaste').onclick = function () {
    if (!navigator.clipboard || !navigator.clipboard.readText) { $('cErr').textContent = 'Máy này không cho đọc bộ nhớ tạm. Hãy dán vào ô bên dưới.'; return; }
    navigator.clipboard.readText().then(function (t) {
      var c = parseCode(t);
      if (c) connect(c.url, c.key);
      else $('cErr').textContent = 'Chưa thấy mã kết nối trong bộ nhớ tạm. Hãy copy mã hoặc link kết nối trước.';
    }, function () { $('cErr').textContent = 'Chưa được phép đọc bộ nhớ tạm. Hãy dán vào ô bên dưới.'; });
  };

  $('demoBtn').onclick = function () {
    cfg = { demo: true }; save(LS.cfg, cfg);
    if (!rows.length) { rows = sampleData(); persist(); }
    $('settings').classList.remove('show'); syncLabel(); render();
    toast('Đang dùng thử với dữ liệu mẫu. Vào ⚙ để kết nối thật.');
  };

  function copyText(text, msg) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { toast(msg); }, function () { prompt('Copy nội dung này:', text); });
  }
  $('copyCode').onclick = function () {
    copyText(location.origin + location.pathname + '#c=' + encodeURIComponent(cfg.url + '#' + cfg.key), 'Đã copy link kết nối');
  };

  $('exportCsv').onclick = function () {
    var lines = [['Ngày', 'Giờ', 'Lý do', 'Số tiền', 'Nhóm', 'Loại']];
    rows.slice().sort(function (a, b) { return a.ts - b.ts; }).forEach(function (x) {
      var d = new Date(x.ts);
      lines.push([pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(), hhmm(d), x.note, x.amount, x.cat, x.amount > 0 ? 'Thu' : 'Chi']);
    });
    var csv = '﻿' + lines.map(function (l) { return l.map(function (c) { c = String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\n');
    var file = new File([csv], 'so-thu-chi.csv', { type: 'text/csv' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(function () {}); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  };

  function sampleData() {
    var out = [], now = new Date(), items = [
      [-35000, 'ăn sáng', 'Ăn uống'], [-29000, 'cà phê', 'Ăn uống'], [-60000, 'ăn trưa', 'Ăn uống'], [-80000, 'xăng', 'Đi lại'],
      [-250000, 'đi chợ', 'Ăn uống'], [-450000, 'mua áo', 'Mua sắm'], [-120000, 'grab', 'Đi lại'], [-200000, 'thuốc', 'Sức khỏe']];
    for (var mo = 11; mo >= 0; mo--) {
      var base = new Date(now.getFullYear(), now.getMonth() - mo, 1);
      out.push({ id: uid(), ts: new Date(base.getFullYear(), base.getMonth(), 5, 9).getTime(), note: 'lương', amount: 15000000, cat: 'Lương' });
      out.push({ id: uid(), ts: new Date(base.getFullYear(), base.getMonth(), 6, 20).getTime(), note: 'tiền nhà', amount: -4000000, cat: 'Nhà cửa' });
      out.push({ id: uid(), ts: new Date(base.getFullYear(), base.getMonth(), 12, 20).getTime(), note: 'tiền điện', amount: -(600000 + (mo % 4) * 150000), cat: 'Nhà cửa' });
      if (mo % 5 === 2) out.push({ id: uid(), ts: new Date(base.getFullYear(), base.getMonth(), 18, 15).getTime(), note: 'sửa xe + du lịch', amount: -14000000, cat: 'Giải trí' });
      var last = mo === 0 ? now.getDate() : 28;
      for (var d = 1; d <= last; d++) {
        for (var k = 0; k < 2; k++) {
          var it = items[(d * 3 + k * 5 + mo) % items.length];
          var ts = new Date(base.getFullYear(), base.getMonth(), d, 7 + k * 6, (d * 7) % 60).getTime();
          if (ts > now.getTime()) continue;
          out.push({ id: uid(), ts: ts, note: it[1], amount: it[0], cat: it[2] });
        }
      }
    }
    return out;
  }

  /* ---------------- Khởi động ---------------- */
  window.addEventListener('online', sync);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') sync(); });
  window.addEventListener('resize', function () { if (tab === 'report') renderReport(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

  updatePreview(); syncLabel(); render();
  var fromLink = parseCode(location.hash);
  if (fromLink) {
    history.replaceState(null, '', location.pathname); // xóa mã khỏi thanh địa chỉ
    if (!cfg || cfg.demo || cfg.url !== fromLink.url || cfg.key !== fromLink.key) { openSettings(); connect(fromLink.url, fromLink.key); return; }
  }
  if (!cfg) openSettings(); else sync();
})();
