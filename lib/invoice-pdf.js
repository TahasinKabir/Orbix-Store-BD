'use strict';
/**
 * The invoice as a PDF file: GET /verify/<company invoice>/<code>/pdf, the Download PDF button on the QR page.
 * Same content and look as invoiceHTML in legacy/Shared.html (the admin's printed invoice), drawn here because the server has no browser.
 * Small rules (names, quantity, discount rows, logos, QR) are taken from Shared.html and QrMaker.html, so both always agree.
 * Fonts in lib/fonts: Inter and Noto Sans Bengali (SIL OFL), Bengali only for ৳ and Bengali letters.
 */
const path = require('path');
const SVGtoPDF = require('svg-to-pdfkit');
const { file } = require('./runtime');
const { productLogo } = require('./invoice-page');

const SRC = file('Shared.html');
const cut = (from, to) => { const a = SRC.indexOf(from), b = SRC.indexOf(to, a); if (a < 0 || b < 0) throw new Error('Shared.html changed: ' + from); return SRC.slice(a, b); };
const S = new Function([cut('const promoCut =', '/** "Scan to verify"'), cut('const QTY_RX', '/** One printed page'), cut('function invWho(', 'function invoiceHTML('),
  cut('const CLAUDE_POLICY_URL', 'const PROOF_NOTICE'), cut('const CLAUDE_RULES', 'const storeTitle')].join('\n') +
  ';return { discRows, planBase, lineQty, invEmails, invWho, hasClaude, hasAiPlan, CLAUDE_RULES, CLAUDE_POLICY_URL };')();
const svgOf = (name, from) => (SRC.slice(SRC.indexOf(from)).match(new RegExp('\\b' + name + ": '(<svg[\\s\\S]*?</svg>)'")) || [])[1] || '';
const TILE = { Bank: svgOf('Bank', 'const PM_LOGOS'), bKash: svgOf('bKash', 'const PM_LOGOS') };
const ICON = { wa: (SRC.match(/const WA_SVG = '(<svg[\s\S]*?<\/svg>)'/) || [])[1] || '', fb: svgOf('fb', 'const INV_ICONS'), em: svgOf('em', 'const INV_ICONS') };
const MARK = Buffer.from((SRC.match(/ORBIX_MARK = 'data:image\/png;base64,([^']+)'/) || [])[1] || '', 'base64');
const qrMatrix = (() => { const g = {}; new Function('globalThis', file('QrMaker.html').replace(/<\/?script>/g, ''))(g); return g.qrMatrix; })();

const INK = '#0b1530', GREY = '#6b7280', LINE = '#e5e7eb', GREEN = '#0a9d6c';
const W = 595.28, H = 841.89, M = 32, R = W - M;
const day10 = v => String(v || '').slice(0, 10);
const isBkash = m => /bkash|mfs|nagad|rocket/i.test(m || '');
const money = n => '৳' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Everything the invoice prints. The caller has already checked the code. */
async function load(pool, invoiceId) {
  const { rows } = await pool.query(`SELECT i.invoice_id, i.order_id, i.date::text AS date, i.items_json, i.subtotal, i.discount, i.method, i.fee, i.fee_pct, i.fee_flat, i.total, i.paid, i.due, i.status,
      i.promo_type, i.promo_code, i.promo_pct, i.promo_discount, i.name, i.cid, c.type, c.name AS cname, c.rep_name, c.job_role, c.whatsapp, c.email, c.address, c.city, c.postal_code,
      (SELECT json_agg(json_build_object('date', p.date::text, 'amount', p.amount, 'method', p.method, 'trxId', p.trx_id) ORDER BY p.date, p.payment_id) FROM payments p WHERE p.invoice_id = i.invoice_id) AS pays
    FROM invoices i LEFT JOIN customers c ON c.cid = i.cid WHERE i.invoice_id = $1`, [invoiceId]);
  const r = rows[0]; if (!r) return null;
  let items = []; try { items = JSON.parse(r.items_json) || []; } catch (e) {}
  return { invoiceId: r.invoice_id, orderId: r.order_id, date: day10(r.date), items, subtotal: +r.subtotal, discount: +r.discount, method: r.method, fee: +r.fee, feePct: +r.fee_pct, feeFlat: +r.fee_flat,
    total: +r.total, paid: +r.paid, due: +r.due, status: r.status, promoType: r.promo_type, promoCode: r.promo_code, promoPct: r.promo_pct, promoDiscount: r.promo_discount, payments: r.pays || [],
    cust: { cid: r.cid, type: r.type, name: r.cname || r.name, repName: r.rep_name, jobRole: r.job_role, whatsapp: r.whatsapp, email: r.email, address: r.address, city: r.city, postalCode: r.postal_code } };
}

/** → Promise<Buffer>. verifyUrl = what the QR opens. */
async function draw(inv, verifyUrl, CONFIG) {
  const { default: PDFDocument } = await import('pdfkit');   // not require(): pdfkit's font library is ESM only and Vercel refuses require() of ESM
  const store = CONFIG.BRAND + ' Store', F = f => path.join(__dirname, 'fonts', f);
  const doc = new PDFDocument({ size: 'A4', margin: 0, font: F('inter-latin-400-normal.ttf'), info: { Title: 'Invoice ' + inv.invoiceId, Author: store } });
  const chunks = []; doc.on('data', c => chunks.push(c));
  const done = new Promise((ok, bad) => { doc.on('end', () => ok(Buffer.concat(chunks))); doc.on('error', bad); });
  [['r', 'inter-latin-400-normal'], ['s', 'inter-latin-600-normal'], ['b', 'inter-latin-800-normal'], ['bn', 'noto-sans-bengali-bengali-400-normal'], ['bnb', 'noto-sans-bengali-bengali-700-normal']]
    .forEach(([k, f]) => doc.registerFont(k, F(f + '.ttf')));

  /* Text: each piece in the font that has its letters, wrapped to a width by words (long words are split) */
  const runs = (s, w) => (String(s).match(/[\u0980-\u09FF]+|[^\u0980-\u09FF]+/g) || []).map(t => [t, /[\u0980-\u09FF]/.test(t) ? (w === 'r' ? 'bn' : 'bnb') : w]);
  const width = (s, z, w) => runs(s, w).reduce((n, [t, f]) => n + doc.font(f).fontSize(z).widthOfString(t), 0);
  const lines = (s, z, w, max) => {
    const out = []; let cur = '';
    String(s).split(/\s+/).filter(Boolean).forEach(word => {
      if (cur && width(cur + ' ' + word, z, w) <= max) { cur += ' ' + word; return; }
      if (cur) out.push(cur);
      while (width(word, z, w) > max && word.length > 1) { let n = word.length - 1; while (n > 1 && width(word.slice(0, n), z, w) > max) n--; out.push(word.slice(0, n)); word = word.slice(n); }
      cur = word;
    });
    return cur || !out.length ? out.concat(cur) : out;
  };
  const line = (s, x, y, z = 9, w = 'r', color = INK, right) => {   // one line; x = right edge when right
    if (right) x -= width(s, z, w);
    runs(s, w).forEach(([t, f]) => { doc.font(f).fontSize(z).fillColor(color).text(t, x, y, { lineBreak: false, baseline: 'alphabetic' }); x += doc.widthOfString(t); });
  };
  const svg = (code, x, y, w, h, color) => {
    code = (code.match(/<svg[\s\S]*<\/svg>/) || [''])[0]; if (!code) return false;
    const pic = code.match(/<image[^>]*href="\/assets\/brands\/([\w-]+\.svg)"/);
    if (pic) code = file('store/brands/' + pic[1]).replace(/^[\s\S]*?(?=<svg)/, '');
    doc.save(); try { SVGtoPDF(doc, color ? code.replace('<svg ', `<svg fill="${color}" `) : code, x, y, { width: w, height: h, warningCallback() {} }); } catch (e) { doc.restore(); return false; }
    doc.restore(); return true;
  };
  const hr = (y, x1 = M, x2 = R) => doc.moveTo(x1, y).lineTo(x2, y).lineWidth(.7).strokeColor(LINE).stroke();
  let y, pages = 1;
  const room = h => { if (y + h > H - M) { doc.addPage({ size: 'A4', margin: 0 }); pages++; y = M + 10; } };

  // Header
  doc.save().roundedRect(M, 36, 32, 32, 7).clip().image(MARK, M, 36, { width: 32 }).restore();
  line(store, M + 39, 47, 13.5, 'b'); line(CONFIG.TAGLINE, M + 39, 58, 8.5, 'r', GREY);
  const k = CONFIG.CONTACT_LINKS || {};
  [['wa', '#25D366', 'https://wa.me/' + CONFIG.WHATSAPP_BUSINESS], ['fb', '#1877F2', k.facebook], ['em', '#475569', k.email && 'mailto:' + k.email]].filter(c => c[2]).forEach(([n, color, url], i) => {
    const x = M + 39 + i * 19; doc.circle(x + 7, 72, 7).fill(color); svg(ICON[n], x + 3, 68, 8, 8, '#ffffff'); doc.link(x, 65, 14, 14, url); });
  line('INVOICE', R, 47, 13, 'b', INK, true); line(inv.invoiceId, R, 59, 8.5, 's', INK, true);
  y = 70; if (inv.orderId) { line(inv.orderId, R, y, 8.5, 'r', GREY, true); y += 11; } line(inv.date, R, y, 8.5, 'r', GREY, true);
  const paidUp = inv.status === 'Paid' && inv.due <= 0, tag = paidUp ? ['#d1fae5', '#047857'] : inv.paid > 0 ? ['#fef3c7', '#92400e'] : ['#fee2e2', '#b91c1c'];
  const tw = width(inv.status, 7.5, 's') + 12; doc.roundedRect(R - tw, y + 5, tw, 14, 7).fill(tag[0]); line(inv.status, R - 6, y + 14.8, 7.5, 's', tag[1], true);

  // Bill to | Invoice details
  const top = 124, mid = 356; line('Bill to', M, top, 9, 'b'); hr(top + 7, M, mid - 14); line('Invoice details', mid, top, 9, 'b'); hr(top + 7, mid, R);
  y = top + 21;
  const pair = (label, values, x, vx, max) => { let first = true; values.forEach(v => lines(v, 8.8, 's', max).forEach(t => { room(4); if (first) line(label, x, y, 8.8, 'r', GREY); first = false; line(t, vx, y, 8.8, 's'); y += 13; })); y += 1; };
  const kv = (l, v) => pair(l, v, M, M + 78, mid - 14 - M - 78);
  const mails = S.invEmails(inv, inv.cust), lineAddr = (inv.items.find(it => it.billingAddress) || {}).billingAddress;
  const addr = lineAddr || (S.hasAiPlan(inv) ? [inv.cust.address, inv.cust.city, inv.cust.postalCode].filter(Boolean).join(', ') : '');
  const bk = isBkash(inv.method), pm = bk ? 'bKash' : 'Bank';
  y = top + 21; pair('Invoice number', [inv.invoiceId], mid, mid + 80, R - mid - 80); if (inv.orderId) pair('Order ID', [inv.orderId], mid, mid + 80, R - mid - 80); pair('Date of issue', [inv.date], mid, mid + 80, R - mid - 80);
  line('Payment method', mid, y, 8.8, 'r', GREY); svg(TILE[pm], mid + 80, y - 9, 11, 11); line(pm, mid + 95, y, 8.8, 's');
  const rightEnd = y + 13; y = top + 21;
  kv('CID', [inv.cust.cid]); S.invWho(inv.cust).forEach(([l, v]) => kv(l, l === 'Designation' ? String(v).split(' · ') : [v]));
  if (mails.length) kv(mails.length > 1 ? 'Emails' : 'Email', mails); if (addr) kv('Billing address', [addr]);
  if (pages === 1) y = Math.max(y, rightEnd);

  // Items
  const cPer = M + 158, cQty = R - 116, perW = cQty - 26 - cPer;
  y += 10; room(60); line('Item', M + 5, y, 8, 's', GREY); line('Period', cPer, y, 8, 's', GREY); line('Qty', cQty, y, 8, 's', GREY); line('Price', R - 4, y, 8, 's', GREY, true); y += 10; hr(y);
  inv.items.forEach(it => {
    const name = lines(it.service || '', 8.8, 's', cPer - M - 40), plan = it.plan ? lines(S.planBase(it.plan), 8, 'r', cPer - M - 40) : [], h = Math.max(40, 18 + (name.length + plan.length) * 12);
    room(h + 4); const cy = y + h / 2; let ty = cy - (name.length + plan.length) * 6 + 9;
    doc.roundedRect(M + 5, cy - 10, 20, 20, 5).fill('#16161a');
    const logo = productLogo(it.service), wide = /bicon wide/.test(logo) ? 17 : 13;
    if (!svg(logo, M + 15 - wide / 2, cy - wide / 2, wide, wide)) { const c = String(it.service || '?').trim().slice(0, 1).toUpperCase(); line(c, M + 15 - width(c, 10, 's') / 2, cy + 3.6, 10, 's', '#F5F5F7'); }
    name.forEach(t => { line(t, M + 32, ty, 8.8, 's'); ty += 12; }); plan.forEach(t => { line(t, M + 32, ty, 8, 'r', GREY); ty += 12; });
    period(it, cPer, cy, perW);
    const q = S.lineQty(it); line(String(q), cQty, cy + 3, 8.8, 's'); if (q > 1) line(' × ' + money(Math.round(it.price / q * 100) / 100), cQty + width(String(q), 8.8, 's'), cy + 3, 8, 'r', GREY);
    line(money(it.price), R - 4, cy + 3, 8.8, 'r', INK, true); y += h; hr(y);
  });
  function period(it, x, cy, w) {
    if (it.addon) return line('One time', x, cy + 3, 8.8, 's');
    const a = day10(it.startDate), b = day10(it.expiryDate), ms = d => /^\d{4}-\d\d-\d\d$/.test(d) ? Date.parse(d + 'T00:00:00Z') : NaN, n = new Date(), t = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());   // TZ = Asia/Dhaka
    const side = (d, right) => { if (isNaN(ms(d))) return; line(+d.slice(8) + ' ' + MON[d.slice(5, 7) - 1], right ? x + w : x, cy - 5, 8.8, 's', INK, right); line(d.slice(0, 4), right ? x + w : x, cy + 5.5, 7.5, 'r', GREY, right); };
    side(a); side(b, true); if (isNaN(ms(b))) return;
    const days = Math.round((ms(b) - t) / 864e5), wait = isNaN(ms(a)) ? 0 : Math.round((ms(a) - t) / 864e5), s = (c, u) => c + ' day' + (c === 1 ? '' : 's') + (u || '');
    const [txt, col] = wait > 0 ? ['Starts in ' + s(wait), '#2563eb'] : days > 0 ? [s(days, ' left'), days <= 3 ? '#b45309' : '#16a34a'] : days === 0 ? ['Ends today', '#b45309'] : ['Ended ' + s(-days, ' ago'), '#dc2626'];
    line(txt, x + w / 2 - width(txt, 8.5, 's') / 2, cy - 2.5, 8.5, 's', col);
    const done = wait > 0 ? 0 : days <= 0 ? 1 : isNaN(ms(a)) ? 0 : Math.min(1, Math.max(0, (t - ms(a)) / ((ms(b) - ms(a)) || 1)));
    doc.roundedRect(x, cy + 11, w, 3.6, 1.8).fill(LINE); if (done > .01) doc.roundedRect(x, cy + 11, Math.max(3.6, w * done), 3.6, 1.8).fill(col);
  }

  // QR + PAID stamp | totals
  const pays = inv.payments, disc = S.discRows(inv); room(150 + (pays.length + disc.length) * 13); const y0 = y + 14;
  const grid = qrMatrix(verifyUrl), cell = 64 / grid.length; doc.fillColor(INK);
  grid.forEach((r, j) => r.forEach((on, i) => { if (on) doc.rect(M + 3 + i * cell, y0 + j * cell, cell + .03, cell + .03); })); doc.fill(INK); doc.link(M, y0, 70, 70, verifyUrl);
  line('Scan to verify', M, y0 + 79, 8.2, 'b'); ['Verify this purchase', 'online at', verifyUrl.replace(/^https?:\/\//, '').split('/')[0]].forEach((t, i) => line(t, M, y0 + 89 + i * 9.5, 7, 'r', GREY));
  if (paidUp) {
    const at = pays.map(p => day10(p.date)).sort().pop() || inv.date, sx = M + 88, sy = y0 + 24, c = '#57b894', mid2 = (s, yy, z) => line(s, sx + 33 - width(s, z, 'b') / 2, yy, z, 'b', c);
    doc.save().rotate(-12, { origin: [sx + 33, sy + 23] }).lineWidth(1.5).strokeColor(c).roundedRect(sx, sy, 66, 46, 5).stroke().lineWidth(.6).roundedRect(sx + 2.6, sy + 2.6, 60.8, 40.8, 3.5).stroke();
    mid2(store.toUpperCase(), sy + 13, 5.4); mid2('PAID', sy + 29, 15); mid2(at, sy + 38, 5.4); doc.restore();
  }
  const tx = 372; y = y0 + 6;
  const sum = (l, v, z = 9, w = 'r', c = INK) => { const ls = lines(l, z, w, R - tx - width(v, z, w) - 10); ls.forEach((t, i) => { line(t, tx, y, z, w, c); if (!i) line(v, R, y, z, w, c, true); if (i < ls.length - 1) y += 11; }); y += 17; };
  sum('Subtotal', money(inv.subtotal)); disc.forEach(([l, v]) => sum(l, '− ' + money(v)));
  line('Payment method', tx, y, 9); { const w = width(pm, 8.5, 's'); svg(TILE[pm], R - w - 16, y - 9, 11, 11); line(pm, R, y, 8.5, 's', INK, true); } y += 17;
  if (inv.fee) sum('Charge (' + [inv.feePct ? inv.feePct + '%' : '', inv.feeFlat ? money(inv.feeFlat) : ''].filter(Boolean).join(' + ') + ')', money(inv.fee));
  hr(y - 9, tx, R); y += 5; sum('Total', money(inv.total), 11, 'b'); sum('Paid', money(inv.paid));
  pays.forEach(p => sum([day10(p.date), isBkash(p.method) ? 'bKash' : 'Bank', p.trxId].filter(Boolean).join(' · '), money(p.amount), 8.5, 'r', GREY)); sum('Due', money(inv.due), 9, 'b');

  // End
  y = Math.max(y, y0 + 134); room(40);
  if (paidUp) line('Paid in full — thank you!', M, y, 9.5, 'b', GREEN); else line('Payment due: ' + money(inv.due) + '. Message us on WhatsApp to pay.', M, y, 9.5, 'b', '#b45309'); y += 16;
  if (S.hasClaude(inv)) {
    room(20 + S.CLAUDE_RULES.length * 24); line('Important Claude Usage Guidelines', M, y + 4, 8.8, 'b'); y += 17;
    S.CLAUDE_RULES.concat([['Full Policy', 'Claude Usage Policy: ' + S.CLAUDE_POLICY_URL]]).forEach(([a, b]) => lines(a + ': ' + b, 7.8, 'r', R - M - 10).forEach((t, i) => { if (!i) line('•', M, y, 7.8); line(t, M + 9, y, 7.8, 'r', GREY); y += 11; }));
    y += 4;
  }
  room(34); hr(y); y += 13;
  lines('This is a system-generated invoice and does not require a physical signature. Authenticity can be verified anytime by scanning the QR code above.', 7.2, 'r', R - M)
    .forEach(t => { line(t, W / 2 - width(t, 7.2, 'r') / 2, y, 7.2, 'r', GREY); y += 10; });
  doc.end(); return done;
}

module.exports = { load, draw };
