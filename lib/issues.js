'use strict';
/**
 * Issue Tracker: customers report a problem at /issues and chat with Orbix there; admins answer in the panel's Issues tab.
 *
 * Kept apart from Code.gs on purpose: every call here is one or two small queries on its own tables (no global lock, no loading of
 * all data), so an open chat can check for new messages every two seconds. Clearing demo data, the auto-delete of customers without orders and
 * the sheet import never touch these tables; which customer an issue belongs to is worked out in the admin panel from the WhatsApp number.
 *
 * Who may open an issue: only someone with its private key (128 random bits, made here, stored hashed). It is kept on the
 * customer's device and in their private link (/issues/ISS-001#key, the part after # is never sent to a server). A WhatsApp number
 * alone finds its issues (ID, product, status, last update) but no message, screenshot, name or CID, and opens no chat.
 *
 *   customer  POST /api/issues            { whatsapp, product, message, image }  →  { id, key }
 *             GET  /api/issues/:id        X-Issue-Key, ?after=<last message id>  →  { issue, messages }
 *             POST /api/issues/:id/reply  X-Issue-Key  { message, image }
 *             POST /api/issues/mine       { items: [{ id, key }] }  →  status + unread of the issues saved on this device
 *             POST /api/issues/find       { whatsapp }  →  the issues reported with this number, without any of the conversation
 *             GET  /api/issues/:id/image/:n   X-Issue-Key
 *   admin     GET  /api/admin-issues?since=<rev>, GET /:id, POST /:id/reply, /:id/status, /:id/read, GET /:id/image/:n   (X-Admin-Token)
 */
const crypto = require('crypto');
const express = require('express');
const { getPool, ensureSchema } = require('./db');

const STATUSES = ['Open', 'In Progress', 'Resolved'];
const MAX_TEXT = 2000, MAX_IMAGE = 1.5e6, MAX_BODY = 2.2e6, MAX_IMAGES = 40, SHOW = 500;

const fail = (msg, code) => Object.assign(new Error(msg), { shown: true, code: code || 400 });
const idText = n => 'ISS-' + String(n).padStart(3, '0');
const idNum = s => { const m = /^ISS-(\d{1,9})$/i.exec(String(s || '')); return m ? Number(m[1]) : 0; };
const hash = k => crypto.createHash('sha256').update('orbix-issue:' + k).digest('hex');
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Same rule as normalizePhone_ in Code.gs, so the number can be matched with a customer's */
function phoneOf(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^01\d{9}$/.test(d)) d = '88' + d;
  if (/^880/.test(d) ? !/^8801[3-9]\d{8}$/.test(d) : !/^[1-9]\d{9,14}$/.test(d)) throw fail('Enter a valid WhatsApp number, for example 017XXXXXXXX.');
  return d;
}
function textOf(v) {
  const t = String(v == null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  if (t.length > MAX_TEXT) throw fail(`Please keep the message under ${MAX_TEXT} characters.`);
  return t;
}
/** Screenshot sent as a data: URL. The type is read from the file itself, not from what the sender says it is. */
function imageOf(v) {
  if (!v) return null;
  const m = /^data:image\/[a-z+.-]+;base64,([A-Za-z0-9+/]+=*)$/.exec(String(v));
  if (!m) throw fail('That file is not a picture. Use a JPG, PNG or WebP screenshot.');
  const b = Buffer.from(m[1], 'base64');
  if (b.length > MAX_IMAGE) throw fail('That screenshot is too large. Please use one under 1.5 MB.');
  const type = b.length < 24 ? '' : b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'image/jpeg'
    : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])) ? 'image/png'
    : b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP' ? 'image/webp' : '';
  if (!type) throw fail('That file is not a picture. Use a JPG, PNG or WebP screenshot.');
  return { type, b };
}

const ISO = c => `to_char(${c} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const MSGS = `SELECT m.id::int AS id, m.sender AS "from", m.body AS text, ${ISO('m.created_at')} AS at,
    (SELECT i.id::int FROM issue_images i WHERE i.message_id = m.id) AS image FROM issue_messages m`;

/** Writes to one issue at a time: takes the next revision after a lock, so "everything since revision N" never misses a change */
async function change(fn) {
  const c = await getPool().connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(727003)');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
}
async function addMessage(c, n, from, text, image, admin) {
  if (image) {
    const { rows } = await c.query('SELECT count(*)::int AS n FROM issue_images WHERE issue_id = $1', [n]);
    if (rows[0].n >= MAX_IMAGES) throw fail('This issue already has the most screenshots it can hold. Please send more on WhatsApp.');
  }
  const { rows: [m] } = await c.query('INSERT INTO issue_messages(issue_id, sender, body, admin_id) VALUES ($1, $2, $3, $4) RETURNING id', [n, from, text, admin || '']);
  if (image) await c.query('INSERT INTO issue_images(issue_id, message_id, type, data) VALUES ($1, $2, $3, $4)', [n, m.id, image.type, image.b]);
  // preview = last thing a person wrote; status lines count as news for the customer, but not as a preview
  const preview = (text || 'Screenshot').replace(/\s+/g, ' ').slice(0, 160);
  await c.query(`UPDATE issues SET rev = nextval('issues_rev'), updated_at = now(),
      preview = CASE WHEN $2 = 'system' THEN preview ELSE $3 END, preview_from = CASE WHEN $2 = 'system' THEN preview_from ELSE $2 END,
      last_customer = CASE WHEN $2 = 'customer' THEN $4 ELSE last_customer END, last_staff = CASE WHEN $2 = 'customer' THEN last_staff ELSE $4 END
    WHERE id = $1`, [n, from, preview, m.id]);
  return m.id;
}
/** A line in the activity log: it rings the admin bell */
const log = (c, action, details) => c.query(`INSERT INTO activity_log(time, actor, action, details) VALUES (now() AT TIME ZONE $1, 'customer', $2, $3)`,
  [process.env.TZ || 'Asia/Dhaka', action, details]);

/** jsonBody(req, limit), adminSession(req, res) and limitVisitor(req, prefix, max, seconds, message) come from app.js */
module.exports = function issues({ jsonBody, adminSession, limitVisitor }) {
  const guard = h => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { await ensureSchema(); await h(req, res); }
    catch (e) {
      if (!e.shown) console.error('[issues] ' + (e && e.message));
      if (!res.headersSent) res.status(e.shown ? e.code : 500).json({ ok: false, error: e.shown ? e.message : 'Something went wrong. Please try again.' });
    }
  };
  const sendImage = async (req, res, n) => {
    const { rows: [i] } = await getPool().query('SELECT type, data FROM issue_images WHERE id = $1 AND issue_id = $2', [Number(req.params.image) || 0, n]);
    if (!i) throw fail('That screenshot was not found.', 404);
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" }).type(i.type).send(i.data);
  };
  const messages = async (req, n) => (await getPool().query(`SELECT * FROM (${MSGS} WHERE m.issue_id = $1 AND m.id > $2 ORDER BY m.id DESC LIMIT ${SHOW}) x ORDER BY id`,
    [n, Math.max(0, Math.min(2e9, Number(req.query.after) || 0))])).rows;

  /* ---------------- customer ---------------- */
  const pub = express.Router();
  const limited = (req, prefix, max, sec) => limitVisitor(req, prefix, max, sec).catch(e => { throw fail(e.message, 429); });
  const limitImage = async req => { await limited(req, 'ISI_', 8, 600); await limited(req, 'ISD_', 30, 86400); };
  /** Same answer for a wrong key and for an issue that doesn't exist, so Issue IDs can't be tested */
  async function mine(req) {
    const n = idNum(req.params.id), key = String(req.get('x-issue-key') || '').slice(0, 64);
    const { rows: [i] } = n && key ? await getPool().query('SELECT id, key_hash FROM issues WHERE id = $1', [n]) : { rows: [] };
    if (!i || !sameHash(i.key_hash, hash(key))) throw fail('This issue can only be opened on the device that reported it, or with its private link.', 404);
    return n;
  }
  const view = `'ISS-' || lpad(id::text, greatest(3, length(id::text)), '0') AS id, status, product, ${ISO('created_at')} AS created, ${ISO('updated_at')} AS updated`;

  pub.post('/', guard(async (req, res) => {
    const b = await jsonBody(req, MAX_BODY);
    const phone = phoneOf(b.whatsapp), text = textOf(b.message), image = imageOf(b.image);
    if (text.length < 5) throw fail('Tell us what went wrong in a few words.');
    await limited(req, 'ISN_', 5, 600);
    if (image) await limitImage(req);
    const key = crypto.randomBytes(16).toString('base64url');
    const n = await change(async c => {
      const { rows: [seen] } = await c.query(`SELECT count(*)::int AS n FROM issues WHERE whatsapp = $1 AND created_at > now() - interval '1 day'`, [phone]);
      if (seen.n >= 10) throw fail('Too many new issues today. Please continue in one you already opened, or message us on WhatsApp.', 429);
      const want = String(b.product || '').slice(0, 120);
      const { rows: [p] } = want ? await c.query('SELECT name FROM products WHERE name = $1 LIMIT 1', [want]) : { rows: [] };
      const { rows: [i] } = await c.query(`INSERT INTO issues(key_hash, whatsapp, product, rev) VALUES ($1, $2, $3, nextval('issues_rev')) RETURNING id`, [hash(key), phone, p ? p.name : '']);
      await addMessage(c, i.id, 'customer', text, image);
      await log(c, 'NEW_ISSUE', `${idText(i.id)}${p ? ' · ' + p.name : ''} · ${text.replace(/\s+/g, ' ').slice(0, 90)}`);
      return i.id;
    });
    res.json({ ok: true, id: idText(n), key });
  }));
  pub.post('/mine', guard(async (req, res) => {
    const b = await jsonBody(req, 2e4);
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 50).map(x => ({ n: idNum(x && x.id), h: hash(String(x && x.key || '').slice(0, 64)) })).filter(x => x.n);
    const { rows } = items.length ? await getPool().query(`SELECT ${view}, preview, preview_from AS "previewFrom", last_staff > customer_seen AS unread
      FROM issues JOIN unnest($1::int[], $2::text[]) AS k(n, h) ON k.n = id AND k.h = key_hash ORDER BY updated_at DESC`, [items.map(x => x.n), items.map(x => x.h)]) : { rows: [] };
    res.json({ ok: true, issues: rows });
  }));
  /** By number alone, so only what a stranger who knows the number may see: never the preview, the key or whose number it is */
  pub.post('/find', guard(async (req, res) => {
    const phone = phoneOf((await jsonBody(req, 1e4)).whatsapp);
    await limited(req, 'ISF_', 20, 600);
    const { rows } = await getPool().query(`SELECT ${view} FROM issues WHERE whatsapp = $1 ORDER BY issues.updated_at DESC LIMIT 50`, [phone]);
    res.json({ ok: true, issues: rows });
  }));
  pub.get('/:id', guard(async (req, res) => {
    const n = await mine(req), list = await messages(req, n);
    const last = list.reduce((m, x) => x.from === 'customer' ? m : x.id, 0);
    if (last) await getPool().query('UPDATE issues SET customer_seen = $2 WHERE id = $1 AND customer_seen < $2', [n, last]);
    const { rows: [issue] } = await getPool().query(`SELECT ${view} FROM issues WHERE id = $1`, [n]);
    res.json({ ok: true, issue, messages: list });
  }));
  pub.post('/:id/reply', guard(async (req, res) => {
    const n = await mine(req), b = await jsonBody(req, MAX_BODY), text = textOf(b.message), image = imageOf(b.image);
    if (!text && !image) throw fail('Type a message first.');
    await limited(req, 'ISR_', 40, 600);
    if (image) await limitImage(req);
    await change(async c => {
      const { rows: [i] } = await c.query('SELECT product, last_customer <= admin_seen AS quiet FROM issues WHERE id = $1', [n]);
      await addMessage(c, n, 'customer', text, image);
      // One bell per round: more messages before an admin has looked are already covered by the unread dot
      if (i.quiet) await log(c, 'ISSUE_REPLY', `${idText(n)}${i.product ? ' · ' + i.product : ''} · ${(text || 'Screenshot').replace(/\s+/g, ' ').slice(0, 90)}`);
    });
    res.json({ ok: true });
  }));
  pub.get('/:id/image/:image', guard(async (req, res) => sendImage(req, res, await mine(req))));

  /* ---------------- admin ---------------- */
  const adm = express.Router();
  const admin = h => guard(async (req, res) => {
    const who = await adminSession(req, res); if (!who) return;
    let n = 0;
    if (req.params.id) {
      n = idNum(req.params.id);
      if (!(n && (await getPool().query('SELECT 1 FROM issues WHERE id = $1', [n])).rows.length)) throw fail('That issue was not found.', 404);
    }
    await h(req, res, n, who);
  });
  const ROW = `SELECT ${view}, whatsapp, preview, preview_from AS "previewFrom", rev::int AS rev, last_customer::int AS "lastCustomer", last_customer > admin_seen AS unread FROM issues`;
  const row = async n => (await getPool().query(ROW + ' WHERE id = $1', [n])).rows[0];

  adm.get('/', admin(async (req, res) => {
    const { rows } = await getPool().query(ROW + ' WHERE rev > $1 ORDER BY rev', [Math.max(0, Math.min(2e9, Number(req.query.since) || 0))]);
    res.json({ ok: true, issues: rows });
  }));
  adm.get('/:id', admin(async (req, res, n) => res.json({ ok: true, messages: await messages(req, n), issue: await row(n) })));
  adm.post('/:id/read', admin(async (req, res, n) => {
    const upTo = Math.max(0, Math.min(2e9, Number((await jsonBody(req, 1e4)).upTo) || 0));   // a message that arrived meanwhile stays unread
    await change(c => c.query(`UPDATE issues SET admin_seen = least($2, last_customer), rev = nextval('issues_rev') WHERE id = $1 AND admin_seen < least($2, last_customer)`, [n, upTo]));
    res.json({ ok: true, issue: await row(n) });
  }));
  adm.post('/:id/reply', admin(async (req, res, n, who) => {
    const text = textOf((await jsonBody(req, 5e4)).message); if (!text) throw fail('Type a message first.');
    await change(c => addMessage(c, n, 'support', text, null, who));
    res.json({ ok: true, messages: await messages(req, n), issue: await row(n) });
  }));
  adm.post('/:id/status', admin(async (req, res, n, who) => {
    const status = String((await jsonBody(req, 1e4)).status || ''); if (!STATUSES.includes(status)) throw fail('Choose Open, In Progress or Resolved.');
    await change(async c => {
      const { rowCount } = await c.query('UPDATE issues SET status = $2 WHERE id = $1 AND status <> $2', [n, status]);
      if (rowCount) await addMessage(c, n, 'system', 'Marked as ' + status, null, who);
    });
    res.json({ ok: true, messages: await messages(req, n), issue: await row(n) });
  }));
  adm.get('/:id/image/:image', admin((req, res, n) => sendImage(req, res, n)));

  return { pub, adm };
};
