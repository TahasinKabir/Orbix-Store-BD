'use strict';
/**
 * Passwords given with a company order of the type "Individual Accounts". Each account can have two, both optional: kind 'product' (its login on the
 * product, for example ChatGPT; the only one before 4.33) and kind 'mail' (the email's own password).
 *
 * They live only in the account_secrets table, encrypted with AES-256-GCM. app.js takes them out of a request before Code.gs runs, so they are
 * never in an order, invoice, email, log line, dashboard answer or public page. Only a signed-in admin can read one, one at a time, and every
 * look is written to the activity log (who and which order, never the password).
 *
 * Key: ACCOUNT_KEY (environment variable, SETUP.md). Without it the key comes from OTP_SECRET or the database address. A password written with
 * an older key still opens while that value exists, and is saved again with the newest key.
 */
const crypto = require('crypto');
const express = require('express');

const sources = () => ['ACCOUNT_KEY', 'OTP_SECRET', 'DATABASE_URL', 'POSTGRES_URL'].map(k => process.env[k]).filter(Boolean);
const keyOf = v => crypto.createHash('sha256').update('orbix-accounts|' + v).digest();
/** The order and email are part of the seal, so a row copied to another order does not open */
const tied = (order, x) => Buffer.from([order, x.line, x.email].concat(x.kind === 'mail' ? ['mail'] : []).join('|'));   // product ones look the same as before 4.33
function seal(text, at) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', keyOf(sources()[0]), iv);
  c.setAAD(at);
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
/** { text, old } or null; old = written with a key that is no longer the first */
function unseal(v, at) {
  const b = Buffer.from(v, 'base64');
  for (const [i, s] of sources().entries()) {
    try {
      const d = crypto.createDecipheriv('aes-256-gcm', keyOf(s), b.subarray(0, 12), { authTagLength: 16 });
      d.setAAD(at); d.setAuthTag(b.subarray(-16));
      return { text: Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8'), old: i > 0 };
    } catch (e) { /* another key */ }
  }
  return null;
}

const FNS = { submitCompanyRequest: 0, requestProduct: 0, adminCreateRequest: 1, adminUpdateRequestItems: 2, adminCreateInvoice: 1 };   // where the form is in args
/** Takes the passwords out of a request (args is changed) and returns [{ line, email, kind, password }] or null */
function take(fn, args) {
  if (!Object.hasOwn(FNS, fn) || !Array.isArray(args)) return null;
  const f = args[FNS[fn]]; if (!f || typeof f !== 'object') return null;
  const list = [];
  const from = (box, line) => {
    if (!box || !Array.isArray(box.accounts)) return;
    for (const a of box.accounts) {
      if (!a || typeof a !== 'object') continue;
      const email = String(a.email || '').trim().toLowerCase();
      for (const [key, kind] of [['password', 'product'], ['mailPassword', 'mail']]) {
        const password = a[key] == null ? '' : String(a[key]); delete a[key];
        if (!password || box.purchaseType !== 'Individual') continue;
        if (!email) throw new Error('A password is filled in without its email.');
        if (password.length > 200) throw new Error('The password for ' + email + ' is too long.');
        list.push({ line, email, kind, password });
      }
    }
  };
  from(f, 0);
  if (Array.isArray(f.items)) f.items.forEach((x, i) => from(x, i));
  return list.length ? list : null;
}
const put = (c, order, x) => c.query('INSERT INTO account_secrets(order_id, line, email, kind, sealed) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (order_id, line, email, kind) DO UPDATE SET sealed = EXCLUDED.sealed, set_at = now()',
  [order, x.line, x.email, x.kind, seal(x.password, tied(order, x))]);
/** Saved in the same transaction as the order (Store.save). v = { orderId, list } */
async function save(c, v) { for (const x of v.list) await put(c, v.orderId, x); }
/** A password goes when its order goes, or when its email is taken off the order */
const sweep = c => c.query(`DELETE FROM account_secrets s WHERE NOT EXISTS (SELECT 1 FROM requests r WHERE r.order_id = s.order_id AND s.email = ANY(regexp_split_to_array(lower(r.account_email), '[\\s,;]+')))`);

/** POST /api/admin-accounts { op: 'list' | 'show' | 'set' | 'remove', orderId, line, email, kind, password } */
function router({ jsonBody, adminSession }) {
  const r = express.Router();
  r.post('/', async (req, res) => {
    try {
      const who = await adminSession(req, res); if (!who) return;
      const b = await jsonBody(req, 5e3), db = require('./db').getPool(), order = String(b.orderId || '').slice(0, 40), line = Number(b.line) || 0, email = String(b.email || '').trim().toLowerCase().slice(0, 200), kind = b.kind === 'mail' ? 'mail' : 'product';
      const say = (code, error) => res.status(code).json({ ok: false, error });
      const note = action => db.query('INSERT INTO activity_log(time, actor, action, details) VALUES (now() AT TIME ZONE $1, $2, $3, $4)', [process.env.TZ || 'Asia/Dhaka', who, action, order + ' · ' + email + (kind === 'mail' ? ' · email password' : ' · product password')]);
      if (!order) return say(400, 'Order not found.');
      if (b.op === 'list') return res.json({ ok: true, items: (await db.query('SELECT line, email, kind FROM account_secrets WHERE order_id = $1 ORDER BY line, email, kind', [order])).rows });
      if (b.op === 'show') {
        const { rows } = await db.query('SELECT sealed FROM account_secrets WHERE order_id = $1 AND line = $2 AND email = $3 AND kind = $4', [order, line, email, kind]);
        if (!rows.length) return say(404, 'No password is saved for this account.');
        const at = tied(order, { line, email, kind }), x = unseal(rows[0].sealed, at);
        if (!x) return say(409, 'This password was saved with an older key and can’t be opened any more. Ask the customer and save it again.');
        if (x.old) await put(db, order, { line, email, kind, password: x.text });
        await note('ACCOUNT_PASSWORD_VIEW');
        return res.json({ ok: true, password: x.text });
      }
      if (b.op === 'set') {
        const password = String(b.password || '');
        if (!password || password.length > 200) return say(400, 'Type a password of up to 200 characters.');
        const { rows } = await db.query('SELECT account_email FROM requests WHERE order_id = $1', [order]);
        if (!rows.some(x => String(x.account_email).toLowerCase().split(/[\s,;]+/).includes(email))) return say(404, 'This email is not on the order any more. Refresh and try again.');
        await put(db, order, { line, email, kind, password }); await note('ACCOUNT_PASSWORD_SET');
        return res.json({ ok: true });
      }
      if (b.op === 'remove') {
        await db.query('DELETE FROM account_secrets WHERE order_id = $1 AND line = $2 AND email = $3 AND kind = $4', [order, line, email, kind]); await note('ACCOUNT_PASSWORD_REMOVE');
        return res.json({ ok: true });
      }
      say(400, 'Unknown action.');
    } catch (e) { console.error('[admin-accounts] ' + e.message); res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' }); }
  });
  return r;
}
module.exports = { take, save, sweep, router, seal, unseal };
