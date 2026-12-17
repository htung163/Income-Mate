/* Bộ đọc câu nhập: "45k ăn sáng", "+15tr lương", "hôm qua 1,2tr tiền điện #nhà" */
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
  var THU = [
    ['Lương', ['luong']],
    ['Thưởng', ['thuong', 'bonus']],
    ['Bán hàng', ['ban', 'ban hang', 'khach tra', 'doanh thu']],
    ['Tiền lãi', ['lai', 'lai suat', 'co tuc']],
  ];
  var DEFAULT_CHI = 'Khác', DEFAULT_THU = 'Thu khác';

  function plain(s) {
    return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  }

  function guessCat(note, isIncome) {
    var p = ' ' + plain(note).replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
    var list = isIncome ? THU : CHI;
    var best = null, bestLen = 0;
    for (var i = 0; i < list.length; i++) {
      for (var j = 0; j < list[i][1].length; j++) {
        var kw = list[i][1][j];
        if (p.indexOf(' ' + kw + ' ') >= 0 && kw.length > bestLen) { best = list[i][0]; bestLen = kw.length; }
      }
    }
    return best || (isIncome ? DEFAULT_THU : DEFAULT_CHI);
  }

  var UNITS = { k: 1e3, n: 1e3, 'nghìn': 1e3, 'nghin': 1e3, 'ngàn': 1e3, 'ngan': 1e3, tr: 1e6, 'triệu': 1e6, trieu: 1e6, m: 1e6, 'củ': 1e6, cu: 1e6, 'tỷ': 1e9, 'tỉ': 1e9, ty: 1e9, ti: 1e9, 'đ': 1, d: 1, vnd: 1, 'vnđ': 1, dong: 1, 'đồng': 1 };
  var AMOUNT_RE = /(^|[^\p{L}\d])(\d[\d.,]*)\s*(nghìn|nghin|ngàn|ngan|triệu|trieu|tr|củ|cu|tỷ|tỉ|ty|ti|vnđ|vnd|đồng|dong|k|n|m|đ|d)?(?![\p{L}\d])/giu;

  function toNumber(str, unit) {
    var mult = unit ? UNITS[unit.toLowerCase()] : 0;
    var v;
    if (mult && mult > 1) {
      var s = str.replace(/,/g, '.');
      if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
      v = parseFloat(s) * mult;
    } else {
      if (/^\d{1,3}([.,]\d{3})+$/.test(str)) v = parseFloat(str.replace(/[.,]/g, ''));
      else v = parseFloat(str.replace(/,/g, '.'));
      if (!mult && v < 1000) v *= 1000; // "45" hiểu là 45.000đ
    }
    return Math.round(v);
  }

  var DAY = 86400000;

  /**
   * @param {string} text  câu người dùng gõ
   * @param {'chi'|'thu'} mode  nút đang chọn (dấu +/- trong câu sẽ ưu tiên hơn)
   * @param {Date} [now]
   * @returns {{ok:boolean, amount:number, note:string, cat:string, ts:number, error?:string}}
   */
  function parseEntry(text, mode, now) {
    now = now || new Date();
    var s = ' ' + String(text || '').trim() + ' ';
    var income = mode === 'thu';

    // Dấu + / - ở đầu câu
    var sign = s.match(/^\s*([+-])/);
    if (sign) { income = sign[1] === '+'; s = s.replace(/^\s*[+-]/, ' '); }

    // Nhóm ghi tay: #ăn uống  (lấy tới hết câu hoặc tới dấu # tiếp theo)
    var tag = null;
    s = s.replace(/#([^#]+)/, function (_, t) { tag = t.trim(); return ' '; });

    // Ngày: hôm qua / hôm kia / 15/12 / 15/12/2026
    var date = new Date(now.getTime());
    var p = plain(s);
    var rel = p.match(/(^|\s)(hom qua|hqua|hom kia)(\s|$)/);
    if (rel) {
      date = new Date(now.getTime() - (rel[2] === 'hom kia' ? 2 : 1) * DAY);
      s = s.replace(/(^|\s)(hôm qua|hom qua|hqua|hôm kia|hom kia)(?=\s|$)/i, ' ');
    }
    var dm = s.match(/(^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s|$)/);
    if (dm) {
      var dd = +dm[2], mm = +dm[3], yy = dm[4] ? +dm[4] : now.getFullYear();
      if (yy < 100) yy += 2000;
      if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
        date = new Date(yy, mm - 1, dd, now.getHours(), now.getMinutes());
        if (!dm[4] && date.getTime() > now.getTime() + DAY) date.setFullYear(yy - 1); // "28/12" gõ vào tháng 1 → năm ngoái
        s = s.replace(dm[0], dm[1] + ' ');
      }
    }

    // Số tiền: ưu tiên số có đơn vị (k, tr...), nếu không có thì lấy số đầu tiên
    var matches = [], m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(s))) matches.push(m);
    var pick = null;
    for (var i = 0; i < matches.length; i++) if (matches[i][3]) { pick = matches[i]; break; }
    if (!pick && matches.length) pick = matches[0];
    if (!pick) return { ok: false, error: 'Chưa thấy số tiền. Ví dụ: 45k ăn sáng' };

    var amount = toNumber(pick[2], pick[3]);
    if (!amount || !isFinite(amount)) return { ok: false, error: 'Số tiền không hợp lệ' };

    var start = pick.index + pick[1].length;
    var note = (s.slice(0, start) + ' ' + s.slice(pick.index + pick[0].length)).replace(/\s+/g, ' ').trim();
    note = note.replace(/^[,.:;\-–]+|[,.:;\-–]+$/g, '').trim();

    var cat = tag ? cap(tag) : guessCat(note, income);
    if (!note) note = cat;

    return { ok: true, amount: income ? amount : -amount, note: note, cat: cat, ts: date.getTime() };
  }

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  var api = { parseEntry: parseEntry, guessCat: guessCat, CATEGORIES: { chi: CHI.map(function (c) { return c[0]; }).concat(DEFAULT_CHI), thu: THU.map(function (c) { return c[0]; }).concat(DEFAULT_THU) } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThuChiParse = api;
})(this);
