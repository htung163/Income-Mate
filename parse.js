/* Bộ đọc câu nhập: "45k ăn sáng", "+15tr lương", "1tr2 tiền điện", "hôm qua 2tr rưỡi tiền nhà #nhà" */
(function (root) {
  'use strict';

  // Nhóm chi tiêu & từ khóa (viết không dấu, so khớp theo nguyên từ)
  var CHI = [
    ['Ăn uống', ['an', 'uong', 'an sang', 'an trua', 'an toi', 'com', 'pho', 'bun', 'mi', 'chao', 'banh', 'cafe', 'ca phe', 'cf', 'tra sua', 'tra da', 'nuoc ngot', 'bia', 'nhau', 'lau', 'nuong', 'do an', 'an vat', 'sieu thi', 'grabfood', 'shopeefood', 'trai cay', 'rau', 'di cho', 'quan an']],
    ['Đi lại', ['xang', 'grab', 'be', 'xanh sm', 'taxi', 'gui xe', 've xe', 'xe bus', 'bus', 'sua xe', 'rua xe', 'thay nhot', 'may bay', 've tau', 'phi duong']],
    ['Nhà cửa', ['tien nha', 'thue nha', 'tien dien', 'dien', 'tien nuoc', 'internet', 'wifi', 'mang', 'gas', 'phi chung cu', 'chung cu', 'dich vu', 'rac']],
    ['Mua sắm', ['mua', 'shopee', 'lazada', 'tiki', 'tiktok', 'quan ao', 'giay', 'dep', 'my pham', 'do dung']],
    ['Sức khỏe', ['thuoc', 'kham', 'benh vien', 'nha khoa', 'bao hiem', 'gym', 'tap']],
    ['Giải trí', ['phim', 'cgv', 'du lich', 'game', 'netflix', 'spotify', 'youtube', 'karaoke', 'choi']],
    ['Học tập', ['hoc', 'hoc phi', 'sach', 'khoa hoc']],
    ['Gia đình & quà', ['bo me', 'gui me', 'gui bo', 'qua', 'mung', 'dam cuoi', 'cuoi', 'sinh nhat', 'hieu', 'li xi']],
    ['Điện thoại', ['nap the', 'dien thoai', 'cuoc dien thoai', 'goi cuoc']],
  ];
  // Từ khóa viết CÓ DẤU thì so có dấu ("bán" không nhầm với "bạn", "lãi" không nhầm với "lại")
  var THU = [
    ['Lương', ['luong']],
    ['Thưởng', ['thuong', 'bonus']],
    ['Bán hàng', ['bán', 'ban hang', 'khach tra', 'doanh thu']],
    ['Tiền lãi', ['lãi', 'tien lai', 'lai suat', 'co tuc']],
  ];
  var DEFAULT_CHI = 'Khác', DEFAULT_THU = 'Thu khác';

  // Từ cho biết khoản này là TIỀN VÀO dù đang chọn "Tiền ra".
  // So khớp CÓ DẤU để "1 lượng vàng", "quà người thương" không bị nhầm; số 1 = nhận cả khi gõ không dấu.
  var INCOME_WORDS = [['lương', 1], ['thưởng', 1], ['bonus', 1], ['doanh thu', 1], ['thu nhập', 1], ['thu tiền', 1], ['thu nợ', 1],
    ['khách trả', 1], ['khách chuyển', 1], ['bán hàng', 1], ['cổ tức', 1], ['tiền lãi', 1], ['lãi tiết kiệm', 1], ['lãi ngân hàng', 1],
    ['hoàn tiền', 1], ['được tặng', 1], ['được cho', 0], ['nhận tiền', 1]];

  function plain(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  }

  function words(note) { return ' ' + String(note).normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' '; }

  function guessCat(note, isIncome) {
    var p = ' ' + plain(note).replace(/[^a-z0-9]+/g, ' ').trim() + ' ', acc = words(note);
    var list = isIncome ? THU : CHI;
    var best = null, bestLen = 0;
    for (var i = 0; i < list.length; i++) {
      for (var j = 0; j < list[i][1].length; j++) {
        var kw = list[i][1][j], hay = /[^\x00-\x7f]/.test(kw) ? acc : p;
        if (hay.indexOf(' ' + kw + ' ') >= 0 && kw.length > bestLen) { best = list[i][0]; bestLen = kw.length; }
      }
    }
    return best || (isIncome ? DEFAULT_THU : DEFAULT_CHI);
  }

  function isIncome(note) {
    var low = words(note);
    if (low.indexOf(' bán ') === 0) return true;                 // "bán xe cũ 5tr"
    var asc = low.replace(/\S*[^\x00-\x7f\s]\S*/g, '_');         // chỉ giữ những từ gõ không dấu
    for (var i = 0; i < INCOME_WORDS.length; i++) {
      var w = INCOME_WORDS[i];
      if (low.indexOf(' ' + w[0] + ' ') >= 0 || (w[1] && asc.indexOf(' ' + plain(w[0]) + ' ') >= 0)) return true;
    }
    return false;
  }

  var UNITS = {
    k: 1e3, n: 1e3, 'nghìn': 1e3, nghin: 1e3, 'ngàn': 1e3, ngan: 1e3,
    tr: 1e6, 'triệu': 1e6, trieu: 1e6, m: 1e6, 'củ': 1e6, cu: 1e6,
    'tỷ': 1e9, 'tỉ': 1e9, ty: 1e9, ti: 1e9,
    'chục': 10, chuc: 10, 'trăm': 100, tram: 100,          // "5 chục" = 50k, "5 trăm" = 500k
    'đ': 1, d: 1, vnd: 1, 'vnđ': 1, dong: 1, 'đồng': 1
  };
  var WEAK = { 'chục': 1, chuc: 1, 'trăm': 1, tram: 1 };      // chỉ dùng khi câu không có đơn vị nào khác
  // nhóm 3: đơn vị cho phép viết tắt kiểu 1tr2 / 2k5 / 2tr rưỡi · nhóm 5: đơn vị thường (m, đ…)
  var AMOUNT_RE = /(^|[^\p{L}\d])(\d[\d.,]*)\s*(?:(nghìn|nghin|ngàn|ngan|triệu|trieu|trăm|tram|tr|củ|cu|tỷ|tỉ|ty|ti|chục|chuc|k|n)(\d{1,3}|\s*rưỡi|\s*ruoi)?|(vnđ|vnd|đồng|dong|m|đ|d))?(?![\p{L}\d])/giu;

  function toNumber(str, unit, suf) {
    var u = unit ? unit.toLowerCase() : '', mult = u ? UNITS[u] : 0, v, bare = false, raw = 0;
    if (mult > 1) {
      var s = str.replace(/,/g, '.');
      if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
      v = parseFloat(s);
      if (suf) v += /\d/.test(suf) ? parseFloat('0.' + suf.trim()) : 0.5;   // 1tr2 = 1,2tr · 2tr rưỡi = 2,5tr
      v *= mult;
      if (WEAK[u] && v < 1000) v *= 1000;                                  // "5 trăm" = 500.000đ
    } else {
      if (/^\d{1,3}([.,]\d{3})+$/.test(str)) v = parseFloat(str.replace(/[.,]/g, ''));
      else v = parseFloat(str.replace(/,/g, '.'));
      if (!mult && v < 1000) { raw = v; v *= 1000; bare = true; }          // "45" hiểu là 45.000đ
    }
    return { v: Math.round(v), bare: bare, raw: raw };
  }

  var DAY = 86400000;

  function clean(s) { return s.replace(/\s+/g, ' ').trim().replace(/^[,.:;\-–]+|[,.:;\-–]+$/g, '').trim(); }
  function extend(a, b) { for (var k in b) a[k] = b[k]; return a; }

  /**
   * @param {string} text  câu người dùng gõ
   * @param {'chi'|'thu'} mode  nút đang chọn (dấu +/- trong câu sẽ ưu tiên hơn)
   * @param {Date} [now]
   * @param {{auto?: boolean}} [opts]  auto: tự nhận "lương", "thưởng"… là tiền vào
   * @returns {{ok:boolean, amount:number, note:string, cat:string, ts:number, error?:string}}
   *   kèm: bare/raw (gõ số trơn, VD "45"), amtText (số tiền như đã gõ), dateTxt, noNote, noAmount, income, explicit
   */
  function parseEntry(text, mode, now, opts) {
    now = now || new Date(); opts = opts || {};
    var s = ' ' + String(text || '').normalize('NFC').trim() + ' ';
    var income = mode === 'thu', explicit = false;

    // Dấu + / - ở đầu câu
    var sign = s.match(/^\s*([+-])/);
    if (sign) { income = sign[1] === '+'; explicit = true; s = s.replace(/^\s*[+-]/, ' '); }

    // Nhóm ghi tay: #ăn uống  (lấy tới hết câu hoặc tới dấu # tiếp theo)
    var tag = null;
    s = s.replace(/#([^#]+)/, function (_, t) { tag = t.trim(); return ' '; });

    // Ngày: hôm qua / hôm kia / 15/12 / 15/12/2026
    var date = new Date(now.getTime()), dateTxt = '';
    var rel = /(^|\s)(hom qua|hqua|hom kia)(?=\s|$)/.exec(plain(s)); // plain() giữ nguyên độ dài chữ
    if (rel) {
      var st = rel.index + rel[1].length, en = st + rel[2].length;
      date = new Date(now.getTime() - (rel[2] === 'hom kia' ? 2 : 1) * DAY);
      dateTxt = s.slice(st, en);
      s = s.slice(0, st) + ' ' + s.slice(en);
    }
    var dm = s.match(/(^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s|$)/);
    if (dm) {
      var dd = +dm[2], mm = +dm[3], yy = dm[4] ? +dm[4] : now.getFullYear();
      if (yy < 100) yy += 2000;
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        date = new Date(yy, mm - 1, dd, now.getHours(), now.getMinutes());
        if (!dm[4] && date.getTime() > now.getTime() + DAY) date.setFullYear(yy - 1); // "28/12" gõ vào tháng 1 → năm ngoái
        dateTxt = dm[0].trim();
        s = s.replace(dm[0], dm[1] + ' ');
      }
    }

    // Số tiền: ưu tiên số có đơn vị (k, tr...), rồi tới chục/trăm, cuối cùng là số đầu tiên
    var matches = [], m, i, pick = null;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(s))) matches.push(m);
    for (i = 0; i < matches.length && !pick; i++) {
      var u = (matches[i][3] || matches[i][5] || '').toLowerCase();
      if (u && !WEAK[u]) pick = matches[i];
    }
    for (i = 0; i < matches.length && !pick; i++) if (matches[i][3]) pick = matches[i];
    if (!pick && matches.length) pick = matches[0];

    var note = pick ? clean(s.slice(0, pick.index + pick[1].length) + ' ' + s.slice(pick.index + pick[0].length)) : clean(s);
    var auto = false;
    if (!explicit && opts.auto && !income && isIncome(note)) { income = true; auto = true; }
    var res = { note: note, cat: tag ? cap(tag) : guessCat(note, income), ts: date.getTime(), income: income,
      explicit: explicit, autoIncome: auto, dateTxt: dateTxt };

    if (!pick) return extend(res, { ok: false, noAmount: true, error: 'Chưa thấy số tiền. Ví dụ: 45k ăn sáng' });
    var num = toNumber(pick[2], pick[3] || pick[5], pick[4]);
    if (!num.v || !isFinite(num.v)) return extend(res, { ok: false, error: 'Số tiền không hợp lệ' });

    if (!note) { res.note = res.cat; res.noNote = true; }
    return extend(res, { ok: true, amount: income ? num.v : -num.v, bare: num.bare, raw: num.raw, amtText: pick[0].slice(pick[1].length).trim() }); // bỏ khoảng trắng thừa ở cuối (VD gõ "5" → "5", không phải "5 ")
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  var api = { parseEntry: parseEntry, guessCat: guessCat, isIncome: isIncome, plain: plain,
    CATEGORIES: { chi: CHI.map(function (c) { return c[0]; }).concat(DEFAULT_CHI), thu: THU.map(function (c) { return c[0]; }).concat(DEFAULT_THU) } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThuChiParse = api;
})(this);
