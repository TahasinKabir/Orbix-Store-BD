'use strict';
/** Converting values between what Code.gs writes/reads (Sheets-like) and Postgres columns. */
const TZ = process.env.APP_TIMEZONE || 'Asia/Dhaka';

const isDate = v => Object.prototype.toString.call(v) === '[object Date]';   // works for Dates made inside Code.gs too
const pad = (n, w = 2) => String(n).padStart(w, '0');
function parts(d, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz || TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const o = {};
  f.formatToParts(d).forEach(p => { o[p.type] = p.value; });
  return { y: +o.year, M: +o.month, d: +o.day, H: +o.hour % 24, m: +o.minute, s: +o.second };
}
/** Subset of Java SimpleDateFormat used by Utilities.formatDate */
function formatDate(d, tz, pattern) {
  if (!isDate(d)) d = new Date(d);
  const p = parts(d, tz);
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return String(pattern).replace(/yyyy|yy|MMMM|MMM|MM|M|dd|d|HH|H|hh|h|mm|ss|a/g, t => ({
    yyyy: p.y, yy: pad(p.y % 100), MMM: MON[p.M - 1], MMMM: MON[p.M - 1], MM: pad(p.M), M: p.M, dd: pad(p.d), d: p.d,
    HH: pad(p.H), H: p.H, hh: pad(p.H % 12 || 12), h: p.H % 12 || 12, mm: pad(p.m), ss: pad(p.s), a: p.H < 12 ? 'AM' : 'PM',
  }[t]));
}

const DATE_RX = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

/** JS value written by Code.gs → value stored in Postgres (string/number/null) */
function toDb(type, v) {
  if (v === undefined || v === null) v = '';
  if (type === 'num') {
    if (v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    const n = Number(String(v).replace(/,/g, '').trim());
    return isFinite(n) && String(v).trim() !== '' ? n : null;
  }
  if (type === 'ts' || type === 'date') {
    if (v === '') return null;
    let s;
    if (isDate(v)) s = isNaN(v) ? null : formatDate(v, TZ, 'yyyy-MM-dd HH:mm:ss');
    else {
      const str = String(v).trim();
      const m = str.match(DATE_RX);
      if (m) s = `${m[1]}-${pad(m[2])}-${pad(m[3])} ${pad(m[4] || 0)}:${m[5] || '00'}:${m[6] || '00'}`;
      else { const d = new Date(str); s = isNaN(d) ? null : formatDate(d, TZ, 'yyyy-MM-dd HH:mm:ss'); }
    }
    if (s == null) return null;
    return type === 'date' ? s.slice(0, 10) : s;
  }
  if (isDate(v)) return formatDate(v, TZ, 'yyyy-MM-dd');
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return String(v);
}

/** Postgres value → what readRows_ returned from the sheet */
function fromDb(type, v) {
  if (v === null || v === undefined) return '';
  if (type === 'num') return Number(v);
  if (type === 'ts') return String(v).replace('T', ' ').slice(0, 16);
  if (type === 'date') return String(v).slice(0, 10);
  return String(v);
}

module.exports = { TZ, formatDate, toDb, fromDb };
