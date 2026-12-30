'use strict';
/**
 * Public verification page: GET /verify/<invoice number or order ID> (the QR code on every invoice). Read-only, no login.
 * Anyone can type a number here, so find() names every column it reads and masks the customer before anything is drawn.
 * Company invoices: the QR link also carries a code, /verify/<invoice>/<code> (verifyCode_ in Code.gs). Only with the right code does the page add the
 * representative's name, designation and the account emails, because an email can be enough to open an account. Never a phone or full CID.
 */
const crypto = require('crypto');
const { shell, esc, bdt, productLogo, ICON_OK } = require('./invoice-page');

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const day = v => { const m = String(v || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? `${+m[3]} ${MON[m[2] - 1]} ${m[1]}` : ''; };
const daysTo = d => { const n = new Date(), m = d.match(/^(\d{4})-(\d\d)-(\d\d)/); return Math.round((Date.UTC(m[1], m[2] - 1, m[3]) - Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); };   // TZ = Asia/Dhaka

/** CID-2601D → CID-26•••. Only the start is shown: CIDs run in order and an account without a password opens with its CID,
 *  so the last characters would give the account away. */
const maskCid = cid => { const k = String(cid || '').replace(/^CID-/i, ''); return k ? 'CID-' + k.slice(0, 2) + '•••' : ''; };
const noEmail = s => String(s || '').replace(/\s*\S+@\S+\.\S+/g, '').trim();   // plan names are typed by hand

/** Same as verifyCode_ in Code.gs */
const codeOk = (secret, r, code) => {
  if (!secret || !/^[a-f0-9]{24}$/.test(code || '')) return false;
  return crypto.timingSafeEqual(Buffer.from(crypto.createHash('sha256').update(secret + '|' + r.invoice_id + '|' + r.cid).digest('hex').slice(0, 24)), Buffer.from(code));
};

async function find(pool, id, publicName, code) {
  if (!/^[A-Z0-9][A-Z0-9-]{2,39}$/.test(id)) return null;
  const { rows } = await pool.query(`SELECT i.invoice_id, i.date, i.cid, i.name, i.items_json, i.total, i.paid, i.due, i.status, i.is_demo,
      coalesce((SELECT c.type = 'Company' FROM customers c WHERE c.cid = i.cid), false) AS company,
      (SELECT json_build_object('name', c.rep_name, 'role', c.job_role) FROM customers c WHERE c.cid = i.cid AND c.type = 'Company') AS rep,
      (SELECT value FROM app_settings WHERE key = 'VERIFY_LINK_KEY') AS secret,
      (SELECT json_agg(json_build_object('service', s.service, 'plan', s.plan, 'start', s.start_date::text, 'status', s.status)) FROM subscriptions s WHERE s.invoice_id = i.invoice_id) AS subs
    FROM invoices i WHERE upper(i.invoice_id) = $1 OR (i.order_id <> '' AND upper(i.order_id) = $1) ORDER BY upper(i.invoice_id) = $1 DESC LIMIT 1`, [id]);
  const r = rows[0]; if (!r) return null;
  let items = []; try { items = JSON.parse(r.items_json) || []; } catch (e) {}
  const subs = r.subs || [], full = r.company && codeOk(r.secret, r, code), rep = (full && r.rep) || {};
  return {
    invoiceId: r.invoice_id, name: publicName(r.name, r.company), company: r.company, full, pdf: full ? `/verify/${encodeURIComponent(r.invoice_id)}/${code}/pdf` : '', rep: rep.name || '', role: rep.role || '',
    emails: full ? [...new Set(items.flatMap(it => Array.isArray(it.emails) ? it.emails : [it.accountEmail]).filter(Boolean))] : [], cid: maskCid(r.cid), date: day(r.date), demo: r.is_demo === 'true',
    status: r.status === 'Paid' && Number(r.due) <= 0 ? 'Paid' : Number(r.paid) > 0 ? 'Partial' : 'Unpaid', paid: Number(r.paid), total: Number(r.total),
    items: items.map(it => {
      const s = subs.find(x => x.service === it.service && x.plan === it.plan && x.start === it.startDate);
      return { service: noEmail(it.service), plan: noEmail(it.plan), start: it.startDate, end: it.expiryDate, addon: !!it.addon, cancelled: !!s && s.status === 'Cancelled' };
    }),
  };
}

function validity(it) {
  if (it.addon || !day(it.end)) return ['One-time purchase', ''];
  if (it.cancelled) return ['Cancelled', 'bad'];
  const left = daysTo(it.end), wait = day(it.start) ? daysTo(it.start) : 0;
  if (left < 0) return ['Ended ' + day(it.end), 'bad'];
  if (wait > 0) return [`Starts ${day(it.start)}, valid until ${day(it.end)}`, ''];
  return [`Active until ${day(it.end)}`, 'ok', left === 0 ? 'Ends today' : left === 1 ? '1 day left' : left + ' days left'];
}

const CSS = `<style>
.vb{display:flex;align-items:center;gap:12px;border-radius:14px;padding:14px 16px;font-size:18px;font-weight:700;line-height:1.3;margin-bottom:16px;background:var(--wa-bg);color:var(--wa)}
.vb.ok{background:var(--ok-bg);color:var(--ok)} .vb.bad{background:var(--bad-bg);color:var(--bad)} .vb h1{font:inherit;letter-spacing:0;margin:0}
.vb .ic{flex:none;width:26px;height:26px;stroke-width:2.6;display:block} .vb small{display:block;font-size:14px;font-weight:500;margin-top:1px}
.vi{display:flex;align-items:center;gap:12px;padding:14px 0;border-top:1px solid var(--line)} .vi b,.vi span{display:block} .vi b{font-size:17px} .vi .p{color:var(--muted);font-size:15px}
.vi .v{font-size:14px;font-weight:600;margin-top:3px;color:var(--muted)} .vi .v.ok{color:var(--ok)} .vi .v.bad{color:var(--bad)}
.vi .bicon{flex:none;display:flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:#16161a;color:#F5F5F7;font-size:18px} .vi .bicon svg{width:64%;height:64%} .vi .bicon.wide svg{width:86%}
.mono{font-variant-numeric:tabular-nums;white-space:nowrap}
.vf label{display:block;font-weight:600;margin-bottom:8px} .vf input{width:100%;min-height:48px;border-radius:12px;border:1px solid var(--muted);background:var(--card);color:var(--text);font:inherit;padding:10px 14px;margin-bottom:12px;text-transform:uppercase} .vf input::placeholder{color:var(--muted)}
.vf input:focus-visible,.vf button:focus-visible{outline:2px solid #0A84FF;outline-offset:2px} .vf button{width:100%;border:0;font:inherit;font-weight:600;cursor:pointer}
</style>`;
const ABOUT = 'Check that an Orbix Store invoice is genuine.';
const ICON_WARN = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v3.75m9-.75a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9 3.75h.008v.008H12v-.008Z"/></svg>';
const ICON_DOWN = '<svg class="ic" style="margin-right:8px" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"/></svg>';
const banner = (cls, icon, title, note) => `<div class="vb ${cls}">${icon}<div><h1>${title}</h1>${note ? `<small>${note}</small>` : ''}</div></div>`;
const askWa = (CONFIG, text, line) => `<a class="btn${line ? ' line' : ''}" href="https://wa.me/${esc(CONFIG.WHATSAPP_BUSINESS)}?text=${encodeURIComponent(text)}">Ask us on WhatsApp</a>`;
const form = label => `<form class="vf" action="/verify" method="get"><label for="id">${label}</label>
<input id="id" name="id" required maxlength="40" placeholder="INV-00001" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn">Verify</button></form>`;
const page = (title, body) => shell(title + ' · Orbix Store', CSS + body, ABOUT);

function verifyPage(d, CONFIG) {
  const line = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
  const top = d.status === 'Paid' ? banner('ok', ICON_OK, 'Verified Authentic Purchase', 'Issued by Orbix Store and paid in full')
    : d.status === 'Partial' ? banner('', ICON_WARN, 'Partly Paid', 'This invoice is from Orbix Store, but it is not fully paid yet')
    : banner('', ICON_WARN, 'Not Paid Yet', 'This invoice is from Orbix Store, but no payment is recorded');
  const items = d.items.map(it => { const [v, cls, left] = validity(it);
    return `<div class="vi">${productLogo(it.service)}<div><b>${esc(it.service)}</b>${it.plan ? `<span class="p">${esc(it.plan)}</span>` : ''}<span class="v ${d.status === 'Unpaid' && cls === 'ok' ? '' : cls}">${esc(d.status === 'Unpaid' && cls === 'ok' ? 'Period ends ' + day(it.end) : v + (left ? ' · ' + left : ''))}</span></div></div>`; }).join('');
  return page('Verify ' + d.invoiceId, `<section class="card">${top}${items}
<dl>${line('Invoice', `<span class="mono">${esc(d.invoiceId)}</span>`)}${line(d.company ? 'Company' : 'Customer', esc(d.name))}${d.rep ? line('Name', esc(d.rep)) : ''}${d.role ? line('Designation', esc(d.role).split(' · ').join('<br>')) : ''}${d.emails.length ? line(d.emails.length > 1 ? 'Emails' : 'Email', d.emails.map(e => `<span style="display:block;overflow-wrap:anywhere">${esc(e)}</span>`).join('')) : ''}${d.cid ? line('CID', `<span class="mono">${esc(d.cid)}</span>`) : ''}${line('Purchase date', esc(d.date))}${
    line('Paid amount', `<b>${bdt(d.paid)}</b>${d.status === 'Paid' ? '' : ` <span class="mono">of ${bdt(d.total)}</span>`}`)}</dl>${d.pdf ? `<a class="btn" style="margin-top:18px" href="${esc(d.pdf)}" download>${ICON_DOWN}Download PDF</a>` : ''}</section>
<p class="foot">${d.demo ? 'This is a sample invoice with demo data. ' : ''}${d.full ? 'Make sure these details match the invoice you were given.' : 'Customer details are partly hidden for privacy. Make sure they match the invoice you were given.'}</p>
<p class="foot"><a href="/" style="color:inherit">Visit Orbix Store</a></p>`);
}
function notFoundPage(id, CONFIG) {
  return page('Invoice Not Found', `<section class="card">${banner('bad', ICON_WARN, 'Invoice Not Found', `We have no invoice with the number <span style="overflow-wrap:anywhere">${esc(id)}</span>`)}
${form('Check the number and try again')}${askWa(CONFIG, 'Hi, I could not verify this invoice: ' + id, true)}</section>`);
}
const askPage = CONFIG => page('Verify an invoice', `<section class="card"><h1 style="margin-top:0">Verify an invoice</h1><p class="amt">Scan the QR code on the invoice, or type its number here.</p>${form('Invoice number or order ID')}</section>`);
const busyPage = CONFIG => page('Please wait', `<section class="card">${banner('', ICON_WARN, 'Too many checks', 'Please wait 10 minutes and try again')}${askWa(CONFIG, 'Hi, I want to verify an invoice.', true)}</section>`);

module.exports = { find, verifyPage, notFoundPage, askPage, busyPage, maskCid };
