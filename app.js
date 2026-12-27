/* Income Mate — app */
(function () {
  'use strict';
  var P = window.ThuChiParse;
  var $ = function (id) { return document.getElementById(id); };
  var LS = { cfg: 'tc_cfg', rows: 'tc_rows', pend: 'tc_pending' };
  var coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); // điện thoại / máy tính bảng

  /* ---------------- Lưu trữ cục bộ ---------------- */
  function load(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* hết chỗ */ } }

  var cfg = load(LS.cfg, null);              // {url, key} | {demo:true}
  var rows = load(LS.rows, []);              // [{id, ts, note, amount, cat}]
  var pend = load(LS.pend, { add: [], del: [], upd: [] });
  if (!pend.upd) pend.upd = [];
  function persist() { save(LS.rows, rows); save(LS.pend, pend); }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /* ---------------- Định dạng ---------------- */
  var NF = new Intl.NumberFormat('vi-VN');
  function money(v, signed) { var s = NF.format(Math.abs(v)) + ' đ'; return signed ? (v > 0 ? '+' : v < 0 ? '−' : '') + s : s; }
  var calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); // máy bật "Giảm chuyển động"
  // Số tiền chạy dần từ số cũ sang số mới (0,5 giây); số cuối cùng luôn đúng tuyệt đối
  function setMoney(el, v, signed) {
    var from = el._v, t0 = 0;
    el._v = v; cancelAnimationFrame(el._raf);
    if (from === undefined || from === v || calm || document.hidden) { el.textContent = money(v, signed); return; }
    el._raf = requestAnimationFrame(function step(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / 500), e = 1 - Math.pow(1 - k, 3);
      el.textContent = money(k < 1 ? Math.round(from + (v - from) * e) : v, signed);
      if (k < 1) el._raf = requestAnimationFrame(step);
    });
  }
  // iPhone: cần dòng này thì hiệu ứng "lún nút" khi chạm (:active) mới chạy
  document.addEventListener('touchstart', function () {}, { passive: true });
  function short(v) {
    var a = Math.abs(v), s;
    if (a >= 1e9) s = trim(a / 1e9) + ' tỷ';
    else if (a >= 1e6) s = trim(a / 1e6) + 'tr';
    else if (a >= 1e3) s = trim(a / 1e3) + 'k';
    else s = String(a);
    return (v < 0 ? '−' : '') + s;
  }
  function trim(x) { return (Math.round(x * 10) / 10).toString().replace('.', ','); }
  // Số tiền viết gọn mà vẫn đúng từng đồng (để chèn vào ô nhập): 45k, 1,25tr, 2tỷ, 35.250đ
  function amtText(a) {
    a = Math.abs(Math.round(a));
    if (a >= 1e9 && a % 1e7 === 0) return dec(a / 1e9) + 'tỷ';
    if (a >= 1e6 && a % 1e4 === 0) return dec(a / 1e6) + 'tr';
    if (a >= 1e3 && a < 1e6 && a % 10 === 0) return dec(a / 1e3) + 'k';
    return NF.format(a) + 'đ';
  }
  function dec(x) { return String(+x.toFixed(3)).replace('.', ','); }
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
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fullDate(d) { // "Hôm nay, 19/12" · "T4, 17/12" · năm khác thì thêm năm: "T2, 30/12/2025"
    var now = new Date(), k = dayKey(d), y = dayKey(new Date(Date.now() - 864e5));
    return (k === dayKey(now) ? 'Hôm nay' : k === y ? 'Hôm qua' : WD[d.getDay()]) + ', ' + pad(d.getDate()) + '/' + pad(d.getMonth() + 1) +
      (d.getFullYear() !== now.getFullYear() ? '/' + d.getFullYear() : '');
  }
  function numOpts(n, cur) { var s = ''; for (var i = 0; i < n; i++) s += '<option value="' + i + '"' + (i === cur ? ' selected' : '') + '>' + pad(i) + '</option>'; return s; }
  // Ô chọn ngày giờ 24h: ô ngày (mở lịch của máy, hiện kiểu 19/12/2026) + giờ 00–23 + phút 00–59.
  // Không dùng ô ngày giờ có sẵn của trình duyệt vì nhiều máy hiện kiểu 12 giờ (AM/PM).
  function dtPicker(dateEl, txtEl, hEl, mEl) {
    var last = new Date(), api = {
      set: function (d) { last = d; dateEl.value = ymd(d); txtEl.textContent = fullDate(d); hEl.innerHTML = numOpts(24, d.getHours()); mEl.innerHTML = numOpts(60, d.getMinutes()); },
      get: function () {
        var p = dateEl.value.split('-'), d = p.length === 3 ? new Date(+p[0], +p[1] - 1, +p[2], +hEl.value, +mEl.value) : null;
        return d && !isNaN(d) ? d : null;
      }
    };
    function picked() {
      var d = api.get();
      if (!d) { dateEl.value = ymd(last); return; } // bấm "Xóa" trong lịch → giữ ngày cũ
      last = d; txtEl.textContent = fullDate(d);
      if (api.onchange) api.onchange();
    }
    dateEl.addEventListener('input', picked);
    dateEl.addEventListener('change', picked);
    if (!coarse) dateEl.addEventListener('click', function () { try { this.showPicker(); } catch (e) { /* trình duyệt cũ */ } });
    return api;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  // Chạm vào nút gợi ý không làm ô nhập mất con trỏ (bàn phím không bị tắt / bật lung tung)
  function keepFocus(el) { el.addEventListener('mousedown', function (e) { if (e.target.closest('.sg')) e.preventDefault(); }); }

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

  // Đồng bộ: gửi khoản thêm / sửa / xóa và nhận dữ liệu mới nhất trong 1 lần gọi.
  // ver = số phiên bản dữ liệu máy đang có; máy chủ trả lời "không đổi" thì khỏi tải lại cả danh sách.
  // opts.full: tải lại toàn bộ (mở app, bấm vào chữ "Đã lưu") · opts.quiet: kiểm tra ngầm, không hiện "Đang đồng bộ…"
  var ver = load('tc_ver', ''), legacy = false, lastSync = 0;
  function sync(opts) {
    opts = opts || {};
    if (!cfg || cfg.demo) return Promise.resolve();
    if (syncing) { again = true; return Promise.resolve(); } // đang gửi dở → gửi tiếp ngay sau đó
    if (!navigator.onLine) { syncLabel(); return Promise.resolve(); }
    if (legacy) return syncOld();
    var adds = pend.add.slice(), dels = pend.del.slice(), upds = pend.upd.slice();
    syncing = true; if (!opts.quiet || adds.length || dels.length || upds.length) setSync('wait', 'Đang đồng bộ…');
    inflight = {}; adds.forEach(function (x) { inflight[x.id] = 1; });
    return api({ a: 'sync', add: adds, upd: upds, del: dels, v: opts.full ? '' : ver })
      .then(function (j) {
        var ids = {}; adds.forEach(function (x) { ids[x.id] = 1; });
        pend.add = pend.add.filter(function (x) { return !ids[x.id]; });
        pend.upd = pend.upd.filter(function (x) { return upds.indexOf(x) < 0; });
        pend.del = pend.del.filter(function (id) { return dels.indexOf(id) < 0; });
        if (!j.same) applyServer(j.rows);
        ver = j.v || ''; save('tc_ver', ver); lastSync = Date.now();
        persist(); syncing = false; syncLabel(); if (!j.same) render();
        if (again) { again = false; return sync(); }
      })
      .catch(function (e) {
        syncing = false;
        if (/Lệnh không hợp lệ/.test(e.message)) { legacy = true; return sync(opts); } // phần Google chưa cập nhật → dùng cách cũ
        again = false; setSync('err', 'Lỗi: bấm để thử lại'); console.warn(e);
      });
  }
  // Ghép dữ liệu từ máy chủ với những gì máy này chưa gửi xong
  function applyServer(list) {
    var gone = {}; pend.del.forEach(function (id) { gone[id] = 1; });
    var edited = {}; pend.upd.forEach(function (x) { edited[x.id] = x; });
    var server = list.filter(function (x) { return !gone[x.id]; }).map(function (x) { return edited[x.id] || x; });
    var have = {}; server.forEach(function (x) { have[x.id] = 1; });
    rows = server.concat(pend.add.filter(function (x) { return !have[x.id]; }));
  }
  // Cách cũ (phần Google bản cũ): gửi từng loại rồi tải cả danh sách
  function syncOld() {
    syncing = true; setSync('wait', 'Đang đồng bộ…');
    var adds = pend.add.slice(), dels = pend.del.slice(), upds = pend.upd.slice();
    inflight = {}; adds.forEach(function (x) { inflight[x.id] = 1; });
    var p = Promise.resolve();
    if (adds.length) p = p.then(function () { return api({ a: 'add', entries: adds }); })
      .then(function () { var ids = {}; adds.forEach(function (x) { ids[x.id] = 1; }); pend.add = pend.add.filter(function (x) { return !ids[x.id]; }); persist(); });
    if (upds.length) p = p.then(function () { return api({ a: 'upd', entries: upds }); })
      .then(function () { pend.upd = pend.upd.filter(function (x) { return upds.indexOf(x) < 0; }); persist(); });
    if (dels.length) p = p.then(function () { return api({ a: 'del', ids: dels }); })
      .then(function () { pend.del = pend.del.filter(function (id) { return dels.indexOf(id) < 0; }); persist(); });
    return p.then(function () { return api({ a: 'list' }); })
      .then(function (j) {
        applyServer(j.rows);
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

  function updateEntry(x) {
    rows = rows.map(function (r) { return r.id === x.id ? x : r; });
    var inAdd = false;
    pend.add = pend.add.map(function (r) { if (r.id === x.id) { inAdd = true; return x; } return r; });
    if (cfg && !cfg.demo && (!inAdd || inflight[x.id])) {
      pend.upd = pend.upd.filter(function (r) { return r.id !== x.id; }); pend.upd.push(x);
    }
    persist(); render(); syncLabel(); sync();
  }

  /* ---------------- Sửa một khoản ---------------- */
  var editing = null, editMode = 'chi';
  function setEditMode(m) {
    editMode = m;
    [].forEach.call($('eType').children, function (c) { c.classList.toggle('on', c.dataset.v === m); });
    var cats = P.CATEGORIES[m].slice(), cur = $('eCat').value || (editing && editing.cat);
    if (cur && cats.indexOf(cur) < 0) cats.unshift(cur);
    $('eCat').innerHTML = cats.map(function (c) { return '<option' + (c === cur ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
    if (editing) editSugg();
  }
  var ePick = dtPicker($('eDate'), $('eDateTxt'), $('eH'), $('eM'));
  function openEdit(x) {
    if (coarse && document.activeElement) document.activeElement.blur(); // iPhone: cất bàn phím đang mở của ô nhập
    editing = x;
    $('eAmount').value = NF.format(Math.abs(x.amount));
    $('eNote').value = x.note;
    $('eCat').value = ''; $('eCat').innerHTML = '<option>' + esc(x.cat) + '</option>';
    ePick.set(new Date(x.ts));
    $('eErr').textContent = '';
    setEditMode(x.amount > 0 ? 'thu' : 'chi');
    $('edit').classList.add('show');
  }
  function closeEdit() { $('edit').classList.remove('show'); editing = null; }
  // Gợi ý khi sửa số tiền: hiện số đọc được + các mức tiền hay dùng cho lý do này (gõ số trơn thì 45k / 450k / 4,5tr…)
  function editSugg() {
    var v = $('eAmount').value.trim(), html = '';
    var pa = v ? P.parseEntry(v + ' x', 'chi') : null, a = pa && pa.ok ? Math.abs(pa.amount) : 0;
    if (a && v !== NF.format(a)) html = '<span class="slabel">= ' + money(a) + '</span>';
    var list = pa && pa.ok && pa.bare ? cands(pa.raw) : amountOpts($('eNote').value, $('eCat').value, editMode === 'thu', a);
    if (list.length) html += '<div class="arow">' + list.map(function (c) { return '<button type="button" class="sg amt' + (c === a ? ' on' : '') + '" data-a="' + c + '"><span class="n">' + amtText(c) + '</span></button>'; }).join('') + '</div>';
    $('eSugg').innerHTML = html;
  }
  $('eAmount').addEventListener('input', editSugg);
  $('eNote').addEventListener('input', editSugg);
  $('eCat').addEventListener('change', editSugg);
  keepFocus($('eSugg'));
  $('eSugg').addEventListener('click', function (e) {
    var b = e.target.closest('.sg'); if (!b) return;
    $('eAmount').value = NF.format(+b.dataset.a); editSugg();
  });
  $('eType').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setEditMode(b.dataset.v); });
  $('eCancel').onclick = closeEdit;
  $('edit').addEventListener('click', function (e) { if (e.target === this) closeEdit(); });
  $('eNewCat').onclick = function () {
    var n = prompt('Tên nhóm mới:'); if (!n || !n.trim()) return;
    n = n.trim(); var o = document.createElement('option'); o.textContent = n; $('eCat').appendChild(o); $('eCat').value = n;
  };
  $('eDelete').onclick = function () {
    if (!editing) return;
    if (confirm('Xóa khoản "' + editing.note + '" ' + money(editing.amount, true) + '?')) { removeEntry(editing.id); closeEdit(); }
  };
  $('eSave').onclick = function () {
    if (!editing) return;
    var pa = P.parseEntry($('eAmount').value + ' x', 'chi');
    if (!pa.ok) { $('eErr').textContent = 'Số tiền không hợp lệ. VD: 45000, 45k, 1tr2'; return; }
    var d = ePick.get();
    if (!d) { $('eErr').textContent = 'Ngày giờ không hợp lệ.'; return; }
    var amt = Math.abs(pa.amount);
    var x = { id: editing.id, ts: d.getTime(), note: $('eNote').value.trim() || $('eCat').value, amount: editMode === 'thu' ? amt : -amt, cat: $('eCat').value || 'Khác' };
    updateEntry(x); closeEdit();
    toast('Đã sửa ' + money(x.amount, true) + ' · ' + x.note);
  };

  /* ---------------- Gợi ý từ lịch sử ---------------- */
  // Mỗi lý do đã nhập → số lần, các số tiền hay dùng, giờ hay nhập. Tính lại mỗi khi dữ liệu đổi.
  var hist = [], histBy = {}, catAmt = {};
  var DEF_CAT = { 'Khác': 1, 'Thu khác': 1 };
  // Mức tiền gợi ý khi lý do chưa có lịch sử (6 mức mỗi nhóm)
  var DEF_AMT = {
    'Ăn uống': [15e3, 20e3, 30e3, 50e3, 100e3, 200e3], 'Đi lại': [10e3, 20e3, 50e3, 100e3, 200e3, 500e3],
    'Nhà cửa': [100e3, 200e3, 500e3, 1e6, 2e6, 5e6], 'Mua sắm': [50e3, 100e3, 200e3, 300e3, 500e3, 1e6],
    'Sức khỏe': [50e3, 100e3, 200e3, 300e3, 500e3, 1e6], 'Giải trí': [50e3, 100e3, 200e3, 300e3, 500e3, 1e6],
    'Học tập': [50e3, 100e3, 200e3, 500e3, 1e6, 3e6], 'Gia đình & quà': [100e3, 200e3, 300e3, 500e3, 1e6, 2e6],
    'Điện thoại': [20e3, 50e3, 100e3, 150e3, 200e3, 300e3], 'Lương': [5e6, 8e6, 10e6, 12e6, 15e6, 20e6],
    'Thưởng': [500e3, 1e6, 2e6, 3e6, 5e6, 10e6], 'Bán hàng': [50e3, 100e3, 200e3, 500e3, 1e6, 2e6],
    'Tiền lãi': [50e3, 100e3, 200e3, 500e3, 1e6, 2e6]
  };
  var DEF_ANY = [10e3, 20e3, 50e3, 100e3, 200e3, 500e3];
  // Các mức tiền "tròn" để gợi ý quanh số tiền quen dùng
  var LADDER = [1e3, 2e3, 3e3, 5e3, 10e3, 15e3, 20e3, 25e3, 30e3, 35e3, 40e3, 45e3, 50e3, 60e3, 70e3, 80e3, 90e3, 100e3, 120e3, 150e3,
    200e3, 250e3, 300e3, 350e3, 400e3, 450e3, 500e3, 600e3, 700e3, 800e3, 900e3, 1e6, 1.2e6, 1.5e6, 2e6, 2.5e6, 3e6, 3.5e6, 4e6,
    4.5e6, 5e6, 6e6, 7e6, 8e6, 9e6, 10e6, 12e6, 15e6, 20e6, 25e6, 30e6, 35e6, 40e6, 50e6, 60e6, 70e6, 80e6, 100e6, 150e6, 200e6,
    300e6, 500e6, 1e9, 2e9, 5e9];
  // Khi chưa có lịch sử: những lý do thường tính bằng triệu (để "5 tiền nhà" hiểu là 5tr)
  var GUESS = [['tien nha', 3e6], ['thue nha', 3e6], ['tien phong', 2e6], ['thue phong', 2e6], ['hoc phi', 3e6], ['luong', 10e6], ['thuong', 2e6]];
  // Gợi ý cho người mới (chưa có lịch sử): [lý do, từ giờ, tới giờ]

  function nkey(s) { return P.plain(s).replace(/[^a-z0-9]+/g, ' ').trim(); }
  function buildHist() {
    var now = Date.now(), by = {}, list = [], cats = {};
    rows.forEach(function (x) {
      var thu = x.amount > 0, a = Math.abs(x.amount), w = Math.exp(-Math.max(0, now - x.ts) / (60 * 864e5));
      var ck = (thu ? '+' : '-') + x.cat, cm = cats[ck] || (cats[ck] = {});
      cm[a] = (cm[a] || 0) + 1;
      var p = nkey(x.note); if (!p || p === 'khac' || p === 'thu khac') return;
      var k = (thu ? '+' : '-') + p, e = by[k];
      if (!e) { e = by[k] = { p: p, note: x.note, thu: thu, cat: x.cat, n: 0, last: 0, w: 0, hrs: [], am: {} }; for (var i = 0; i < 24; i++) e.hrs.push(0); list.push(e); }
      e.n++; e.w += w; e.hrs[new Date(x.ts).getHours()] += w;
      if (x.ts >= e.last) { e.last = x.ts; e.note = x.note; e.cat = x.cat; }
      var m = e.am[a] || (e.am[a] = { a: a, n: 0, last: 0 }); m.n++; if (x.ts > m.last) m.last = x.ts;
    });
    list.forEach(function (e) { e.amts = vals(e.am).sort(function (x, y) { return y.n - x.n || y.last - x.last; }); });
    catAmt = {};
    Object.keys(cats).forEach(function (ck) {
      catAmt[ck] = Object.keys(cats[ck]).map(function (a) { return { a: +a, n: cats[ck][a] }; }).sort(function (x, y) { return y.n - x.n; });
    });
    hist = list; histBy = by;
  }
  function vals(o) { return Object.keys(o).map(function (k) { return o[k]; }); }
  // Điểm "hay dùng": dùng càng nhiều, càng gần đây, càng đúng giờ này thì càng cao
  function score(e, h) { return e.w + 1.5 * (e.hrs[(h + 23) % 24] + e.hrs[h] + e.hrs[(h + 1) % 24]); }
  // Số tiền "quen" của một lý do (nếu lần nào cũng gần như cùng một số)
  function usual(e) { var t = e.amts[0]; return t && (e.amts.length === 1 || t.n * 2 >= e.n) ? t.a : 0; }
  function wmedian(list) {
    var s = list.slice().sort(function (x, y) { return x.a - y.a; }), tot = 0, acc = 0, i;
    for (i = 0; i < s.length; i++) tot += s[i].n;
    for (i = 0; i < s.length; i++) { acc += s[i].n; if (acc * 2 >= tot) return s[i].a; }
    return 0;
  }
  function findHist(note, thu) { // đúng lý do đó, hoặc lý do cũ dài nhất nằm trong câu ("tiền nhà tháng 12" → "tiền nhà")
    var k = nkey(note); if (!k) return null;
    var e = histBy[(thu ? '+' : '-') + k]; if (e) return e;
    var p = ' ' + k + ' ', best = null;
    hist.forEach(function (h) { if (h.thu === thu && h.p.length >= 3 && p.indexOf(' ' + h.p + ' ') >= 0 && (!best || h.p.length > best.p.length)) best = h; });
    return best;
  }
  function typical(note, cat, thu) { // số tiền điển hình cho lý do / nhóm này
    var e = findHist(note, thu); if (e) return wmedian(e.amts);
    var p = ' ' + nkey(note) + ' ', i;
    for (i = 0; i < GUESS.length; i++) if (p.indexOf(' ' + GUESS[i][0] + ' ') >= 0) return GUESS[i][1];
    var c = catAmt[(thu ? '+' : '-') + cat], n = 0;
    if (c && !DEF_CAT[cat]) c.forEach(function (x) { n += x.n; });
    return n >= 3 ? wmedian(c) : 0;
  }
  function cands(raw) { // số trơn 45 → 45k, 450k, 4,5tr, 45tr
    var out = [];
    [1e3, 1e4, 1e5, 1e6].forEach(function (m) { var v = Math.round(raw * m); if (v >= 1000 && v <= 1e11 && out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  // Gõ số trơn (VD "5 tiền nhà"): nếu lý do này thường tính bằng triệu thì hiểu là 5tr thay vì 5k
  function smartScale(p) {
    if (!p.bare) return;
    var T = typical(p.note, p.cat, p.amount > 0); if (!T) return;
    var alt = p.raw * 1e6, dA = Math.abs(Math.log10(alt / T)), dB = Math.abs(Math.log10(p.raw * 1e3 / T));
    if (dA < dB && dA <= 0.7) { p.amount = (p.amount > 0 ? 1 : -1) * Math.round(alt); p.scaled = true; }
    p.sure = Math.abs(Math.log10(Math.abs(p.amount) / T)) <= 0.7; // số tiền khớp với thói quen → khỏi hỏi lại
  }
  function replaceAmt(text, tok, rep) { // thay số tiền đã gõ bằng số tiền chọn từ gợi ý
    if (text.normalize) text = text.normalize('NFC'); // cùng kiểu chữ có dấu với bộ đọc
    tok = String(tok || '').trim(); if (!tok) return rep + ' ' + text.trim();
    var re = new RegExp('(^|[^\\p{L}\\d.,/])' + tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\d/])', 'u');
    return re.test(text) ? text.replace(re, function (m0, pre) { return pre + rep; }) : rep + ' ' + text.trim();
  }

  var SG = []; // việc cần làm khi chạm từng nút gợi ý
  function sg(label, sub, cls, act) {
    SG.push(act);
    return '<button type="button" class="sg' + (cls ? ' ' + cls : '') + '" data-i="' + (SG.length - 1) + '"><span class="n">' + label + '</span>' +
      (sub ? '<span class="a">' + sub + '</span>' : '') + '</button>';
  }
  // Hàng trên: số tiền để chọn · hàng dưới: lý do / khoản để chọn
  function renderSugg() {
    SG = [];
    var raw = $('text').value, p = parsed, top = '', bottom = '';
    if (!raw.trim()) { /* ô trống: không gợi ý gì */ }
    else if (p && p.ok && p.noNote) { top = sgScale(p, raw); bottom = sgReasons(p, raw); }
    else if (p && (p.ok || (p.noAmount && p.note))) {
      var thu = p.ok ? p.amount > 0 : !!p.income, long = nkey(p.note).length >= 2, known = long && findHist(p.note, thu);
      bottom = sgComplete(p);
      if (p.ok && p.bare && (p.scaled || !p.sure)) top = sgScale(p, raw);          // "150 tiền nhà": 150k hay 1,5tr? · "5 tiền nhà" → 5tr, cho đổi lại 5k
      else if (known || (!p.ok && long && !bottom)) top = sgAmountOpts(p, raw);    // lý do quen, hoặc chưa gõ số tiền
    }
    var box = $('sugg'), kind = (top ? 'a' : '') + (bottom ? 'b' : '');
    box.innerHTML = (top ? '<div class="arow">' + top + '</div>' : '') + bottom;
    box.classList.toggle('anim', kind !== box._kind); box._kind = kind; // chỉ hiện dần khi đổi loại gợi ý, gõ tiếp thì không nhấp nháy
  }
  // Ô trống: những khoản hay nhập nhất (ưu tiên đúng giờ này: sáng thì "ăn sáng", "cà phê"…)
  // Chạm: điền lý do + số tiền quen dùng. Lý do có nhiều mức tiền (VD "đi chợ") thì chỉ điền lý do để chọn tiền sau.
  function sgEntry(e, tail) {
    var a = usual(e), sign = e.thu ? '+' : '';
    var text = a ? sign + amtText(a) + ' ' + e.note + tail : sign + e.note + tail + ' ';
    return sg(esc(e.note), a ? sign + amtText(a) : '', e.thu ? 'thu' : '', { text: text, mode: 'chi' });
  }
  // Đang gõ lý do: lý do cũ bắt đầu bằng chữ đó ("ca" → "cà phê · 29k")
  function sgComplete(p) {
    var q = nkey(p.note); if (!q || p.noNote) return '';
    var h = new Date().getHours(), tail = p.dateTxt ? ' ' + p.dateTxt : '';
    return hist.filter(function (e) { return e.p !== q && (e.p.indexOf(q) === 0 || e.p.indexOf(' ' + q) > 0); })
      .sort(function (a, b) { return (b.p.indexOf(q) === 0) - (a.p.indexOf(q) === 0) || score(b, h) - score(a, h); })
      .slice(0, 4).map(function (e) {
        if (!p.ok) return sgEntry(e, tail);
        var sign = e.thu ? '+' : (p.explicit && p.amount < 0 ? '-' : '');
        return sg(esc(e.note), '', e.thu ? 'thu' : '', { text: sign + p.amtText + ' ' + e.note + tail });
      }).join('');
  }
  // 6 mức tiền để chọn cho một lý do, xếp từ nhỏ tới lớn:
  // số tiền từng dùng cho lý do đó + các mức tròn xung quanh; lý do mới thì lấy theo nhóm.
  function guessT(note) {
    var p = ' ' + nkey(note) + ' ';
    for (var i = 0; i < GUESS.length; i++) if (p.indexOf(' ' + GUESS[i][0] + ' ') >= 0) return GUESS[i][1];
    return 0;
  }
  function amountOpts(note, cat, thu, cur) {
    var e = findHist(note, thu), out = [], T = 0, dist = function (a, b) { return Math.abs(Math.log(a / b)); };
    function add(a) { if (a > 0 && out.indexOf(a) < 0 && out.length < 6) out.push(a); }
    if (e) { e.amts.slice(0, 3).forEach(function (x) { add(x.a); }); T = wmedian(e.amts); }
    else T = guessT(note);
    if (T) LADDER.slice().sort(function (a, b) { return dist(a, T) - dist(b, T); }).forEach(add);
    else {
      var c = catAmt[(thu ? '+' : '-') + cat], n = 0;
      if (c && !DEF_CAT[cat]) c.forEach(function (x) { n += x.n; });
      if (n >= 3) c.slice(0, 4).forEach(function (x) { add(x.a); });
      (DEF_AMT[cat] || DEF_ANY).forEach(add);
    }
    if (cur && out.indexOf(cur) < 0) { // số đang gõ không có trong danh sách → thêm vào, bỏ mức xa nó nhất
      out.push(cur);
      if (out.length > 6) { var far = 0; out.forEach(function (a, i) { if (dist(a, cur) > dist(out[far], cur)) far = i; }); out.splice(far, 1); }
    }
    return out.sort(function (a, b) { return a - b; });
  }
  function sgAmountOpts(p, raw) {
    var thu = p.ok ? p.amount > 0 : !!p.income, cur = p.ok ? Math.abs(p.amount) : 0;
    var m = raw.match(/^\s*([+-]?)\s*([\s\S]*)$/);
    return amountOpts(p.note, p.cat, thu, cur).map(function (a) {
      var text = p.ok ? replaceAmt(raw, p.amtText, amtText(a)) : m[1] + amtText(a) + ' ' + m[2].trim();
      return sg(amtText(a), '', 'amt' + (a === cur ? ' on' : ''), { text: text });
    }).join('');
  }
  // Gõ số trơn: 45 → chọn 45k / 450k / 4,5tr / 45tr (số đang hiểu được tô màu).
  // Không hiện khi số đó đã khớp thói quen (VD "45 cà phê"), trừ khi app vừa tự đổi sang triệu.
  function sgScale(p, raw) {
    if (!p.bare || (!p.noNote && !p.scaled && p.sure)) return '';
    var cur = Math.abs(p.amount);
    return cands(p.raw).map(function (a) {
      return sg(amtText(a), '', 'amt' + (a === cur ? ' on' : ''), { text: replaceAmt(raw, p.amtText, amtText(a)) });
    }).join('');
  }
  // Mới gõ số tiền: những lý do từng dùng với số tiền này ("35" → "ăn sáng")
  function sgReasons(p, raw) {
    var as = p.bare ? cands(p.raw) : [Math.abs(p.amount)], h = new Date().getHours(), base = raw.trim();
    return hist.map(function (e) {
      var n = 0; e.amts.forEach(function (x) { if (as.indexOf(x.a) >= 0) n += x.n; });
      return { e: e, n: n };
    }).filter(function (x) { return x.n; })
      .sort(function (a, b) { return b.n - a.n || score(b.e, h) - score(a.e, h); }).slice(0, 4)
      .map(function (x) { return sg(esc(x.e.note), '', x.e.thu ? 'thu' : '', { text: (x.e.thu && !/^[+-]/.test(base) ? '+' : '') + base + ' ' + x.e.note }); }).join('');
  }
  function applySugg(act) {
    if (!act) return;
    var inp = $('text');
    inp.value = act.text;
    if (act.mode) { mode = act.mode; modeTouched = false; }
    catOverride = null;
    updatePreview();
    if (!coarse || document.activeElement === inp) { inp.focus(); var n = inp.value.length; try { inp.setSelectionRange(n, n); } catch (e) { /* bỏ qua */ } }
  }
  keepFocus($('sugg'));
  $('sugg').addEventListener('click', function (e) { var b = e.target.closest('.sg'); if (b) applySugg(SG[+b.dataset.i]); });

  /* ---------------- Tab Nhập ---------------- */
  var mode = 'thu', modeTouched = false, parsed = null, catOverride = null, dateOverride = null;

  function showMode(m) { [].forEach.call($('type').children, function (c) { c.classList.toggle('on', c.dataset.v === m); }); }
  // Tiền ra / Tiền vào: bàn phím đang bật thì giữ bật, đang tắt thì giữ tắt (không tự bật lên)
  var typeKb = false;
  $('type').addEventListener('pointerdown', function () { typeKb = document.activeElement === $('text'); });
  $('type').addEventListener('mousedown', function (e) { e.preventDefault(); }); // chạm nút không làm ô nhập mất con trỏ
  $('type').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    mode = b.dataset.v; modeTouched = true; // đã bấm hẳn → không tự đoán tiền vào / ra nữa
    var inp = $('text'); inp.value = inp.value.replace(/^\s*[+-]\s*/, '');
    catOverride = null; updatePreview();
    if (!coarse || typeKb) inp.focus(); // máy tính thì luôn đưa con trỏ về ô nhập (không có bàn phím ảo)
    typeKb = false;
  });
  $('text').addEventListener('input', function () { if (!this.value.trim()) { catOverride = null; dateOverride = null; } updatePreview(); });

  function updatePreview() {
    var t = $('text').value.trim(), box = $('preview');
    parsed = t ? P.parseEntry(t, mode, undefined, { auto: !modeTouched }) : null;
    if (parsed && parsed.ok) smartScale(parsed);
    showMode(!parsed ? mode : (parsed.ok ? parsed.amount > 0 : parsed.income) ? 'thu' : 'chi');
    $('save').disabled = !(parsed && parsed.ok);
    if (!t) {
      box.innerHTML = rows.length < 5 ? '<span class="small">Gõ số tiền và lý do, VD: <b>500k bán hàng</b>, <b>15tr lương</b>, <b>-45k ăn sáng</b> (dấu − ở đầu là tiền ra)</span>' : '';
    } else if (!parsed.ok) {
      box.innerHTML = '<span class="small">' + (parsed.noAmount && parsed.note ? 'Thêm số tiền, VD <b>45k</b>' : esc(parsed.error)) + '</span>';
    } else {
      if (catOverride) parsed.cat = catOverride;
      if (dateOverride) parsed.ts = dateOverride;
      var inc = parsed.amount > 0;
      var cats = P.CATEGORIES[inc ? 'thu' : 'chi'].slice();
      if (cats.indexOf(parsed.cat) < 0) cats.unshift(parsed.cat);
      var d = new Date(parsed.ts), cur = Math.abs(parsed.amount);
      // Chạm vào số tiền → chọn mức khác (các mức hay dùng cho lý do này; gõ số trơn thì có cả 45k / 450k / 4,5tr…)
      var opts = amountOpts(parsed.noNote ? '' : parsed.note, parsed.cat, inc, cur);
      if (parsed.bare) cands(parsed.raw).forEach(function (a) { if (opts.indexOf(a) < 0) opts.push(a); });
      opts.sort(function (a, b) { return a - b; });
      // Dựng 3 ô một lần; các lần sau chỉ sửa chữ bên trong. iPhone có thể báo "đã chọn" khi vòng xoay còn đang mở,
      // nếu thay cả ô chọn lúc đó thì vòng xoay bị đóng ngang.
      if (!$('pAmt')) {
        box.innerHTML =
          '<label class="chip pick"><strong id="pAmtTxt"></strong><select id="pAmt" aria-label="Chọn số tiền"></select></label>' +
          '<label class="chip pick"><span id="pCatTxt"></span><select id="pCat" aria-label="Nhóm"></select></label>' +
          '<button type="button" class="chip pick" id="pWhen" aria-label="Đổi ngày giờ"></button>';
        $('pAmt').onchange = function () { var t = $('text'); t.value = replaceAmt(t.value, parsed.amtText, amtText(+this.value)); refocus(); updatePreview(); };
        $('pCat').onchange = function () { catOverride = this.value; refocus(); updatePreview(); };
        $('pAmt').onblur = $('pCat').onblur = function () { if (parsed && parsed.ok) updatePreview(); }; // đóng vòng xoay → cập nhật danh sách
        $('pWhen').onclick = openWhen;
      }
      var at = $('pAmtTxt'); at.textContent = money(parsed.amount, true); at.className = inc ? 'pos' : 'neg';
      $('pCatTxt').textContent = parsed.cat;
      $('pWhen').textContent = dayLabel(d) + ' ' + hhmm(d);
      setOpts($('pAmt'), opts.map(function (a) { return [a, amtText(a)]; }), cur);
      setOpts($('pCat'), cats.map(function (c) { return [c, c]; }), parsed.cat);
    }
    renderSugg();
  }
  // Đổi danh sách của một ô chọn — trừ khi ô đó đang mở (đang được chọn) thì để nguyên
  function setOpts(sel, list, cur) {
    if (document.activeElement === sel) return;
    var html = list.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
    if (sel._html !== html) { sel.innerHTML = html; sel._html = html; }
    sel.value = String(cur);
  }

  /* ---------------- Bảng chọn ngày giờ (24h) cho khoản đang nhập ---------------- */
  var wPick = dtPicker($('wDate'), $('wDateTxt'), $('wH'), $('wM'));
  // Chọn tới đâu áp dụng tới đó (ô xem trước phía trên đổi theo); "Xong" hay chạm ra ngoài đều chỉ để đóng bảng
  function applyWhen() { var d = wPick.get(); if (d) { dateOverride = d.getTime(); updatePreview(); } }
  wPick.onchange = applyWhen;
  $('wH').addEventListener('change', applyWhen);
  $('wM').addEventListener('change', applyWhen);
  function openWhen() {
    if (!parsed || !parsed.ok) return;
    if (coarse && document.activeElement) document.activeElement.blur(); // iPhone: cất bàn phím, kẻo che mất bảng chọn
    wPick.set(new Date(parsed.ts));
    $('when').classList.add('show');
    if (!coarse) $('wH').focus(); // máy tính: gõ số để chọn giờ, Tab sang phút, Enter là xong
  }
  function closeWhen() { $('when').classList.remove('show'); refocus(); }
  $('wOk').onclick = closeWhen;
  $('when').addEventListener('click', function (e) { if (e.target === this) closeWhen(); });
  // Máy tính: chọn xong thì con trỏ về lại ô nhập để bấm Enter lưu luôn (điện thoại thì không, tránh bật bàn phím)
  function refocus() { if (!coarse) { var inp = $('text'), n = inp.value.length; inp.focus(); try { inp.setSelectionRange(n, n); } catch (e) { /* bỏ qua */ } } }

  $('form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!parsed || !parsed.ok) return;
    if (!cfg) { openSettings(); return; }
    var x = addEntry({ ts: parsed.ts, note: parsed.note, amount: parsed.amount, cat: parsed.cat });
    $('text').value = ''; catOverride = null; dateOverride = null;
    mode = 'thu'; modeTouched = false; // khoản sau mặc định lại là tiền vào
    updatePreview();
    toast('Đã lưu ' + money(x.amount, true) + ' · ' + x.note, function () { removeEntry(x.id); });
  });

  function sum(list) {
    var t = 0, c = 0; list.forEach(function (x) { if (x.amount > 0) t += x.amount; else c -= x.amount; });
    return { thu: t, chi: c, net: t - c };
  }

  function renderAdd() {
    var now = new Date(), y = now.getFullYear(), m = now.getMonth();
    var s = sum(rows.filter(function (x) { var d = new Date(x.ts); return d.getFullYear() === y && d.getMonth() === m; }));
    $('mLabel').textContent = 'Tháng ' + (m + 1) + '/' + y + (s.thu || s.chi ? (s.net >= 0 ? ' · đang lãi' : ' · đang lỗ') : '');
    setMoney($('mNet'), s.net, true);
    $('mNet').className = 'hero' + (s.net > 0 ? ' pos' : s.net < 0 ? ' neg' : '');
    setMoney($('mThu'), s.thu); setMoney($('mChi'), s.chi);
    var recent = rows.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 20);
    $('recent').innerHTML = listHtml(recent, 'Chưa có khoản nào. Gõ thử “500k bán hàng” rồi bấm Lưu.');
    buildHist();
    if (!$('text').value.trim()) updatePreview(); else renderSugg(); // đang gõ dở thì không vẽ lại ô xem trước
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
      var fresh = seen && !seen[x.id]; // khoản mới xuất hiện (vừa thêm, hoặc từ máy khác gửi về) → trượt vào
      html += '<div class="row' + (pendIds[x.id] ? ' pending' : '') + (fresh ? ' new' : '') + '" data-edit="' + esc(x.id) + '"><div class="txt"><div class="note">' + esc(x.note) + '</div>' +
        '<div class="meta">' + esc(x.cat) + ' · ' + hhmm(d) + '</div></div>' +
        '<div class="amt ' + (x.amount > 0 ? 'pos' : 'neg') + '">' + money(x.amount, true) + '</div>' +
        '<button class="del" data-id="' + esc(x.id) + '" aria-label="Xóa">×</button></div>';
    });
    if (rows.length) { seen = seen || {}; rows.forEach(function (x) { seen[x.id] = 1; }); }
    return html;
  }
  var seen = null; // các khoản đã hiện trên màn hình (lần vẽ đầu tiên thì không chạy hiệu ứng)

  document.addEventListener('click', function (e) {
    var r = e.target.closest('.row[data-edit]');
    if (r && !e.target.closest('.del')) {
      var it = rows.filter(function (x) { return x.id === r.dataset.edit; })[0];
      if (it) openEdit(it);
      return;
    }
    var b = e.target.closest('.del'); if (!b) return;
    var x = rows.filter(function (r) { return r.id === b.dataset.id; })[0]; if (!x) return;
    if (!confirm('Xóa khoản "' + x.note + '" ' + money(x.amount, true) + '?')) return;
    var row = b.closest('.row'); row.classList.add('out'); // mờ đi rồi mới xóa
    setTimeout(function () { removeEntry(x.id); }, calm ? 0 : 220);
  });

  /* ---------------- Tab Báo cáo ---------------- */
  var pmode = 'month', anchor = new Date();

  $('pmode').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (pmode === b.dataset.v) return;
    pmode = b.dataset.v;
    [].forEach.call(this.children, function (c) { c.classList.toggle('on', c === b); });
    periodAnim('p-f'); renderReport();
  });
  $('prev').onclick = function () { shift(-1); };
  $('next').onclick = function () { shift(1); };
  function shift(n) {
    var y = anchor.getFullYear(), m = anchor.getMonth();
    if (pmode === 'month') anchor = new Date(y, m + n, 1);
    else if (pmode === 'quarter') anchor = new Date(y, m + 3 * n, 1);
    else anchor = new Date(y + n, m, 1);
    periodAnim(n > 0 ? 'p-r' : 'p-l'); renderReport();
  }
  function periodAnim(c) { // chạy lại hiệu ứng trượt của số liệu báo cáo
    var el = $('tab-report'); el.classList.remove('p-r', 'p-l', 'p-f'); void el.offsetWidth; el.classList.add(c);
  }

  function periodRange() {
    var y = anchor.getFullYear(), m = anchor.getMonth();
    if (pmode === 'month') return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1), label: 'Tháng ' + (m + 1) + '/' + y };
    if (pmode === 'quarter') { var q = Math.floor(m / 3); return { from: new Date(y, q * 3, 1), to: new Date(y, q * 3 + 3, 1), label: 'Quý ' + (q + 1) + '/' + y }; }
    return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1), label: 'Năm ' + y };
  }

  function renderReport() {
    var r = periodRange();
    $('pLabel').textContent = r.label;
    var list = rows.filter(function (x) { return x.ts >= r.from.getTime() && x.ts < r.to.getTime(); })
      .sort(function (a, b) { return b.ts - a.ts; });
    var s = sum(list);
    setMoney($('rThu'), s.thu);
    setMoney($('rChi'), s.chi);
    $('rNetK').textContent = s.net >= 0 ? 'Lãi' : 'Lỗ';
    setMoney($('rNet'), s.net, true);
    $('rNet').className = 'v ' + (s.net >= 0 ? 'pos' : 'neg');

    // Cột của biểu đồ: theo ngày (tháng) hoặc theo tháng (quý, năm)
    var buckets = [];
    if (pmode === 'month') {
      var days = new Date(r.from.getFullYear(), r.from.getMonth() + 1, 0).getDate();
      for (var i = 1; i <= days; i++) buckets.push({ label: String(i), full: i + '/' + (r.from.getMonth() + 1), thu: 0, chi: 0 });
      list.forEach(function (x) { var b = buckets[new Date(x.ts).getDate() - 1]; if (x.amount > 0) b.thu += x.amount; else b.chi -= x.amount; });
    } else {
      var m0 = r.from.getMonth(), n = pmode === 'quarter' ? 3 : 12;
      for (var j = 0; j < n; j++) buckets.push({ label: 'T' + (m0 + j + 1), full: 'Tháng ' + (m0 + j + 1) + '/' + r.from.getFullYear(), thu: 0, chi: 0 });
      list.forEach(function (x) { var b = buckets[new Date(x.ts).getMonth() - m0]; if (x.amount > 0) b.thu += x.amount; else b.chi -= x.amount; });
    }
    drawChart(buckets);

    $('detail').innerHTML = listHtml(list, 'Không có khoản nào trong ' + r.label.toLowerCase() + '.');
  }

  function drawChart(buckets) {
    var box = $('chart'), tip = $('tip');
    var W = Math.max(280, box.clientWidth || 320), H = 170, L = 40, R = 4, T = 10, B = 22;
    var nets = buckets.map(function (b) { return b.thu - b.chi; });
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
        svg += '<path data-b="' + i + '" class="' + (net > 0 ? 'up' : 'dn') + '" style="animation-delay:' + Math.round(i * 300 / buckets.length) + 'ms" d="' + d + '" fill="var(' + (net > 0 ? '--pos' : '--neg') + ')"/>';
      }
      if (i % every === 0 || (every > 1 && i === buckets.length - 1 && i % every > 2)) svg += '<text x="' + cx + '" y="' + (H - 6) + '" text-anchor="middle">' + b.label + '</text>';
      svg += '<rect data-i="' + i + '" x="' + (L + step * i) + '" y="0" width="' + step + '" height="' + H + '" fill="transparent"/>';
    });
    svg += '</svg>';
    box.innerHTML = svg; box.appendChild(tip);
    var key = pmode + periodRange().label; box.classList.toggle('grow', key !== box._key); box._key = key; // đổi kỳ mới cho cột mọc lên

    var s = box.querySelector('svg'), cur = -1;
    // Tìm cột theo vị trí ngón tay / con chuột (kéo ngón tay qua lại để xem từng cột)
    function colAt(e) { var rect = s.getBoundingClientRect(), x = (e.clientX - rect.left) / (rect.width / W); var i = Math.floor((x - L) / step); return i >= 0 && i < buckets.length ? i : -1; }
    function show(e) {
      var i = colAt(e); if (i < 0) return hide();
      if (i === cur && tip.style.display === 'block') return;
      cur = i; s.classList.add('sel');
      [].forEach.call(s.querySelectorAll('path[data-b]'), function (p) { p.classList.toggle('on', +p.dataset.b === i); });
      var b = buckets[i], net = b.thu - b.chi, rect = s.getBoundingClientRect(), k = rect.width / W;
      tip.innerHTML = '<b>' + b.full + '</b>Vào: ' + money(b.thu) + '<br>Ra: ' + money(b.chi) + '<br>' + (net >= 0 ? 'Lãi: ' : 'Lỗ: ') + money(Math.abs(net));
      var cx = (L + step * i + step / 2) * k;
      tip.style.left = Math.min(Math.max(cx, 70), rect.width - 70) + 'px';
      var top = Math.min(y(net), y0) * k - 6;
      tip.style.display = 'block';
      // Cột cao sát mép trên thì đặt bảng số sang bên cạnh cột (không che cột, không che các ô phía trên biểu đồ)
      if (top - tip.offsetHeight < 0) {
        var right = cx < rect.width / 2, gap = bw * k / 2 + 8;
        tip.style.transform = right ? 'translate(0, 0)' : 'translate(-100%, 0)';
        tip.style.left = (right ? cx + gap : cx - gap) + 'px'; tip.style.top = (T * k) + 'px';
      } else { tip.style.transform = ''; tip.style.top = top + 'px'; }
    }
    function hide() { tip.style.display = 'none'; cur = -1; s.classList.remove('sel'); }
    // Máy tính: rê chuột là thấy số, chuột ra ngoài thì ẩn.
    // iPhone: chạm một cái là thấy số và giữ nguyên (không cần giữ tay); chạm lại cột đó hoặc chạm ra ngoài biểu đồ thì ẩn.
    s.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return show(e);
      var i = colAt(e); if (i === cur && tip.style.display === 'block') { hide(); s._skip = true; } else { s._skip = false; show(e); }
    });
    s.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' || (e.buttons && !s._skip)) show(e); });
    s.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
    s.addEventListener('contextmenu', function (e) { e.preventDefault(); }); // giữ lâu không bật menu
    if (box._off) document.removeEventListener('pointerdown', box._off);
    box._off = function (e) { if (!box.contains(e.target)) hide(); };
    document.addEventListener('pointerdown', box._off);
  }

  /* ---------------- Tabs, toast, cài đặt ---------------- */
  // Thanh chọn: thêm một nền trượt; nút nào có class "on" thì nền trượt tới nút đó
  [].forEach.call(document.querySelectorAll('.seg'), function (seg) {
    var btns = [].filter.call(seg.children, function (c) { return c.tagName === 'BUTTON'; });
    var pill = document.createElement('span'); pill.className = 'pill';
    seg.insertBefore(pill, seg.firstChild); seg.classList.add('slide'); seg.style.setProperty('--n', btns.length);
    function upd() {
      var i = -1; btns.forEach(function (b, k) { if (b.classList.contains('on')) i = k; });
      pill.style.opacity = i < 0 ? 0 : 1; if (i >= 0) seg.style.setProperty('--i', i);
    }
    upd(); new MutationObserver(upd).observe(seg, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  var tab = 'add';
  document.querySelector('nav.tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tab !== tab) { var dir = b.dataset.tab === 'report' ? 'from-r' : 'from-l'; // Báo cáo nằm bên phải
      ['tab-add', 'tab-report'].forEach(function (id) { $(id).classList.remove('from-l', 'from-r'); $(id).classList.add(dir); }); }
    tab = b.dataset.tab;
    [].forEach.call(this.children, function (c) { c.classList.toggle('on', c === b); });
    $('tab-add').classList.toggle('hide', tab !== 'add');
    $('tab-report').classList.toggle('hide', tab !== 'report');
    if (tab === 'report') { anchor = new Date(); $('chart')._key = ''; renderReport(); }
    window.scrollTo(0, 0);
    if (tab === 'add' && !coarse) $('text').focus();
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

  // Máy tính: gõ phím ở đâu cũng vào ô nhập; Esc để xóa ô nhập / đóng bảng
  document.addEventListener('keydown', function (e) {
    var a = document.activeElement, inp = $('text'), open = document.querySelector('.sheet.show');
    if (e.key === 'Escape') {
      if (open && open.id === 'edit') closeEdit();
      else if (open && open.id === 'when') closeWhen();
      else if (open && open.id === 'settings' && cfg) $('settings').classList.remove('show');
      else if (a === inp && inp.value) { inp.value = ''; catOverride = null; dateOverride = null; updatePreview(); }
      return;
    }
    if (e.key === 'Enter' && open && open.id === 'when' && !(a && a.tagName === 'BUTTON')) { e.preventDefault(); $('wOk').click(); return; }
    if (open || tab !== 'add' || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ') return;
    if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) return;
    inp.focus(); // phím vừa gõ sẽ vào ô nhập
  });

  function openSettings() {
    var connected = cfg && !cfg.demo;
    $('cUrl').value = ''; $('cKey').value = ''; // không bao giờ hiện lại địa chỉ / mã đã lưu
    $('cErr').textContent = '';
    $('connStatus').classList.toggle('hide', !connected);
    $('connectForm').classList.toggle('hide', !!connected);
    $('connectedBox').classList.toggle('hide', !connected);
    $('setTitle').textContent = connected ? 'Cài đặt' : 'Kết nối dữ liệu';
    $('closeSettings').classList.toggle('hide', !cfg);
    $('demoBtn').classList.toggle('hide', !!connected);
    $('settings').classList.add('show');
  }
  $('changeConn').onclick = function () {
    $('connStatus').classList.add('hide'); $('connectForm').classList.remove('hide');
    $('cErr').textContent = 'Kết nối mới sẽ thay kết nối hiện tại trên máy này.';
  };
  $('openSettings').onclick = openSettings;
  $('closeSettings').onclick = function () { $('settings').classList.remove('show'); };
  $('sync').onclick = function () { if (!cfg) openSettings(); else sync({ full: true }); }; // bấm vào chữ "Đã lưu": tải lại toàn bộ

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
    if (!key) { $('cErr').textContent = 'Thiếu secret key.'; return; }
    $('cErr').textContent = 'Đang kết nối…'; $('cSave').disabled = $('cPaste').disabled = true;
    var wasDemo = cfg && cfg.demo, old = cfg;
    cfg = { url: url, key: key };
    api({ a: 'ping' }).then(function () {
      if (wasDemo || (old && old.url !== url)) { rows = []; pend = { add: [], del: [], upd: [] }; } // đổi kho dữ liệu → bỏ dữ liệu cũ trên máy
      ver = ''; save('tc_ver', ''); legacy = false;
      save(LS.cfg, cfg); persist();
      $('settings').classList.remove('show'); $('cSave').disabled = $('cPaste').disabled = false;
      toast('Đã kết nối. Đang tải dữ liệu…'); sync({ full: true });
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
  function linkFor(key) { return location.origin + location.pathname + '#c=' + encodeURIComponent(cfg.url + '#' + key); }
  $('copyCode').onclick = function () { copyText(linkFor(cfg.key), 'Đã copy link kết nối'); };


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
  window.addEventListener('online', function () { sync(); });
  // Quay lại app: kiểm tra dữ liệu mới (nhẹ: không đổi thì máy chủ chỉ trả lời "không đổi")
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') sync({ quiet: true }); });
  // App đang mở: 30 giây kiểm tra một lần, để máy kia nhập gì là máy này tự hiện, khỏi phải bấm
  setInterval(function () { if (document.visibilityState === 'visible' && Date.now() - lastSync > 25000) sync({ quiet: true }); }, 30000);
  window.addEventListener('resize', function () { if (tab === 'report') renderReport(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');

  updatePreview(); syncLabel(); render();
  var fromLink = parseCode(location.hash);
  if (fromLink) {
    history.replaceState(null, '', location.pathname); // xóa mã khỏi thanh địa chỉ
    if (!cfg || cfg.demo || cfg.url !== fromLink.url || cfg.key !== fromLink.key) { openSettings(); connect(fromLink.url, fromLink.key); return; }
  }
  if (!cfg) openSettings(); else { sync({ full: true }); if (!coarse) $('text').focus(); }
})();
