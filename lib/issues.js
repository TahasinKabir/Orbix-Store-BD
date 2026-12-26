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
 * Personal chats use the same tables and code (kind 'chat', IDs CHAT-001...): one ongoing conversation between a customer and Orbix, not about
 * an issue. They have no status, are never deleted by the 7-day rule and are not found by number. The store starts one from the signed-in
 * profile. A store login has no password, so it only ever starts an empty chat: older messages need the key, like any issue.
 * An admin can send a customer a new private link (issue_keys), for example on WhatsApp.
 *
 * A company's request for an official invoice is an issue too (topic 'invoice', with its cid and order_id). It opens nothing older and changes
 * no order or invoice: an admin makes the invoice as always and sends the file in the chat.
 *
 *   customer  POST /api/issues            { whatsapp, product, message, file }  →  { id, key }
 *             GET  /api/issues/:id        X-Issue-Key, ?after=<last message id>  →  { issue, messages }
 *             POST /api/issues/:id/reply  X-Issue-Key  { message, file: { name, data } }
 *             POST /api/issues/invoice    { company, order, name, note }  →  { id, key }   a company asks for the official invoice of an order
 *             POST /api/issues/chat       { cid, message, file }  →  { id, key, phone }   starts a personal chat
 *             POST /api/issues/mine       { items: [{ id, key }] }  →  status + unread of the issues saved on this device
 *             POST /api/issues/find       { whatsapp }  →  the issues reported with this number, without any of the conversation
 *             GET  /api/issues/:id/file/:n    X-Issue-Key
 *   Both sides get `seen`: the newest message of their own that the other side has had open (two ticks).
 *   admin     POST /api/admin-issues/chat { cid } opens or makes a personal chat, POST /:id/link makes a private link's key
 *             GET  /api/admin-issues?since=<rev>, GET /:id, POST /:id/reply, /:id/status, /:id/read, GET /:id/file/:n   (X-Admin-Token)
 */
const crypto = require('crypto');
const express = require('express');
const { getPool, ensureSchema } = require('./db');

const STATUSES = ['Open', 'In Progress', 'Resolved'];
const MAX_TEXT = 2000, SHOW = 500;
// Vercel accepts requests up to 4.5 MB, and a file grows by a third on the way. Files live in the database, so customers together may fill at most MAX_TOTAL.
const MAX_IMAGE = 1.5e6, MAX_FILE = 3e6, MAX_BODY = 4.3e6, MAX_FILES = 40, MAX_CHAT_FILES = 100, MAX_TOTAL = 250e6;

const fail = (msg, code) => Object.assign(new Error(msg), { shown: true, code: code || 400 });
const CHATS = 1e9;   // personal chats are numbered from here in the same table, so they leave no gaps in the Issue IDs
const idText = n => (n > CHATS ? 'CHAT-' : 'ISS-') + String(n % CHATS).padStart(3, '0');
const idNum = s => { const m = /^(ISS|CHAT)-(\d{1,9})$/i.exec(String(s || '')), n = m ? Number(m[2]) : 0; return n && /^c/i.test(m[1]) ? CHATS + n : n; };
const hash = k => crypto.createHash('sha256').update('orbix-issue:' + k).digest('hex');
/** The key given when it was reported, or one from a private link an admin sent. `h` = the SQL value that holds the hash. */
const OPENS = h => `(issues.key_hash = ${h} OR EXISTS (SELECT 1 FROM issue_keys k2 WHERE k2.issue_id = issues.id AND k2.key_hash = ${h}))`;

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
const sentFile = b => fileOf(b.file || (b.image && { data: b.image }));   // `image`: pages opened before 4.09
const NOT_FILE = 'That file can’t be sent. Use a JPG, PNG or WebP picture, or a PDF, Word (.docx), Excel (.xlsx), TXT or CSV file.';
/** What a file really is, read from its content. The sender's type is ignored; the name only tells .csv from .txt. '' = not allowed. */
function kindOf(b, name) {
  const at = (t, n = 0) => b.toString('latin1', n, n + t.length) === t;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (at('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (at('RIFF') && at('WEBP', 8)) return 'image/webp';
  if (at('%PDF-')) return 'pdf';
  if (at('PK\x03\x04')) {   // Office files are zip archives that list their parts by name; macros are not accepted
    if (!b.includes('[Content_Types].xml') || b.includes('vbaProject.bin')) return '';
    return b.includes('word/document.xml') ? 'docx' : b.includes('xl/workbook.xml') ? 'xlsx' : '';
  }
  const ext = (/\.(txt|csv)$/i.exec(name) || [])[1];
  if (!ext || b.includes(0)) return '';
  try { new TextDecoder('utf-8', { fatal: true }).decode(b); return ext.toLowerCase(); } catch (e) { return ''; }
}
/** Attachment sent as { name, data: 'data:…;base64,…' } */
function fileOf(v) {
  if (!v) return null;
  const m = /^data:[\w.+/;=-]*;base64,([A-Za-z0-9+/]+=*)$/.exec(String(v.data || ''));
  if (!m) throw fail(NOT_FILE);
  const b = Buffer.from(m[1], 'base64'), given = String(v.name || '').slice(-300), type = kindOf(b, given), image = type.startsWith('image/');
  if (!type) throw fail(NOT_FILE);
  if (b.length > (image ? MAX_IMAGE : MAX_FILE)) throw fail(image ? 'That picture is too large. Please use one under 1.5 MB.' : 'That file is too large. Please use one under 3 MB.');
  // Name for the download: no folders, control or text-direction characters, and always the ending of what the file really is
  const base = given.replace(/^.*[\\/]/, '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>:"|?*]/g, '').replace(/\.[^.]*$/, '').trim().slice(0, 80);
  return { type, b, image, name: (base || (image ? 'image' : 'file')) + '.' + (image ? type.slice(6).replace('jpeg', 'jpg') : type) };
}

const ISO = c => `to_char(${c} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`;
const MSGS = `SELECT m.id::int AS id, m.sender AS "from", m.body AS text, ${ISO('m.created_at')} AS at,
    CASE WHEN f.type LIKE 'image/%' THEN f.id::int END AS image,
    CASE WHEN f.type NOT LIKE 'image/%' THEN json_build_object('id', f.id::int, 'name', f.name, 'type', f.type, 'size', f.size) END AS file
  FROM issue_messages m LEFT JOIN issue_images f ON f.message_id = m.id`;
/** Resolved issues are deleted 7 days after they were resolved (tidy). Until the clean-up has run, they are already treated as gone. */
const KEPT = `coalesce(resolved_at > now() - interval '7 days', true)`;

const lineOf = (text, file) => (text || (file.image ? 'Picture' : 'File: ' + file.name)).replace(/\s+/g, ' ');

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
/** The issue as it is once the lock is held: it may have been deleted since the request was checked */
async function current(c, n) {
  const { rows: [i] } = await c.query(`SELECT status, product FROM issues WHERE id = $1 AND ${KEPT}`, [n]);
  if (!i) throw fail('That issue was not found.', 404);
  return i;
}
async function addMessage(c, n, from, text, file, admin) {
  if (file && from === 'customer') {
    const { rows: [t] } = await c.query('SELECT count(*) FILTER (WHERE issue_id = $1)::int AS n, coalesce(sum(size), 0)::float8 AS total FROM issue_images', [n]);
    if (t.n >= (n > CHATS ? MAX_CHAT_FILES : MAX_FILES)) throw fail('This chat already has the most files it can hold. Please send more on WhatsApp.');
    if (t.total + file.b.length > MAX_TOTAL) throw fail('Files can’t be received right now. Please send this one on WhatsApp.');
  }
  const { rows: [m] } = await c.query('INSERT INTO issue_messages(issue_id, sender, body, admin_id) VALUES ($1, $2, $3, $4) RETURNING id', [n, from, text, admin || '']);
  if (file) await c.query('INSERT INTO issue_images(issue_id, message_id, type, data, name, size) VALUES ($1, $2, $3, $4, $5, $6)', [n, m.id, file.type, file.b, file.name, file.b.length]);
  // preview = last thing a person wrote; status lines count as news for the customer, but not as a preview
  const preview = lineOf(text, file).slice(0, 160);
  await c.query(`UPDATE issues SET rev = nextval('issues_rev'), updated_at = now(),
      preview = CASE WHEN $2 = 'system' THEN preview ELSE $3 END, preview_from = CASE WHEN $2 = 'system' THEN preview_from ELSE $2 END,
      last_customer = CASE WHEN $2 = 'customer' THEN $4 ELSE last_customer END, last_staff = CASE WHEN $2 = 'customer' THEN last_staff ELSE $4 END
    WHERE id = $1`, [n, from, preview, m.id]);
  return m.id;
}
const newChat = async (c, phone, keyHash) => (await c.query(`INSERT INTO issues(id, kind, key_hash, whatsapp, rev) VALUES (${CHATS} + nextval('chats_id'), 'chat', $1, $2, nextval('issues_rev')) RETURNING id`, [keyHash, phone])).rows[0].id;
/** A line in the activity log for every customer message: it rings the admin bell. The panel groups them by chat. */
const log = (c, action, details) => c.query(`INSERT INTO activity_log(time, actor, action, details) VALUES (now() AT TIME ZONE $1, 'customer', $2, $3)`,
  [process.env.TZ || 'Asia/Dhaka', action, details]);

/** Deletes issues that have been Resolved for 7 full days, with their messages, files and lines in the activity log (those quote the
 *  customer). IDs come from a sequence, so a deleted one is never given out again. Runs hourly on site visits, in the daily job and
 *  whenever an admin's panel loads issues. */
async function tidy() {
  const { rows } = await getPool().query(`SELECT 1 FROM issues WHERE NOT ${KEPT} OR (status = 'Resolved' AND resolved_at IS NULL) LIMIT 1`);
  if (!rows.length) return 0;
  return change(async c => {
    await c.query(`UPDATE issues SET resolved_at = now(), rev = nextval('issues_rev') WHERE status = 'Resolved' AND resolved_at IS NULL`);   // resolved before the 7-day rule existed: counts from now
    const { rows: old } = await c.query(`DELETE FROM issues WHERE status = 'Resolved' AND NOT ${KEPT} RETURNING id`);
    if (old.length) await c.query(`DELETE FROM activity_log WHERE action IN ('NEW_ISSUE', 'ISSUE_REPLY') AND split_part(details, ' ', 1) = ANY($1)`, [old.map(x => idText(x.id))]);
    return old.length;
  });
}

/** From app.js: jsonBody(req, limit), adminSession(req, res), limitVisitor(req, prefix, max, seconds, message), lockedFor(req, cid) */
module.exports = function issues({ jsonBody, adminSession, limitVisitor, lockedFor }) {
  const guard = h => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { await ensureSchema(); await h(req, res); }
    catch (e) {
      if (!e.shown) console.error('[issues] ' + (e && e.message));
      if (!res.headersSent) res.status(e.shown ? e.code : 500).json({ ok: false, error: e.shown ? e.message : 'Something went wrong. Please try again.', ...(e.shown && e.id ? { id: e.id } : {}) });
    }
  };
  /** Pictures are shown; every other file is only ever handed over as a download, never as something a browser would open and run */
  const sendFile = async (req, res, n) => {
    const { rows: [i] } = await getPool().query('SELECT type, data, name FROM issue_images WHERE id = $1 AND issue_id = $2', [Math.min(2e9, Number(req.params.file) || 0), n]);
    if (!i) throw fail('That file was not found.', 404);
    if (!i.type.startsWith('image/')) { res.attachment(i.name); i.type = 'application/octet-stream'; }
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" }).type(i.type).send(i.data);
  };
  const messages = async (req, n) => (await getPool().query(`SELECT * FROM (${MSGS} WHERE m.issue_id = $1 AND m.id > $2 ORDER BY m.id DESC LIMIT ${SHOW}) x ORDER BY id`,
    [n, Math.max(0, Math.min(2e9, Number(req.query.after) || 0))])).rows;

  /* ---------------- customer ---------------- */
  const pub = express.Router();
  const limited = (req, prefix, max, sec) => limitVisitor(req, prefix, max, sec).catch(e => { throw fail(e.message, 429); });
  const limitFile = async req => { await limited(req, 'ISI_', 8, 600); await limited(req, 'ISD_', 30, 86400); };
  /** Same answer for a wrong key and for an issue that doesn't exist, so Issue IDs can't be tested */
  async function mine(req) {
    const n = idNum(req.params.id), key = String(req.get('x-issue-key') || '').slice(0, 64);
    const { rows: [i] } = n && key ? await getPool().query(`SELECT id FROM issues WHERE id = $1 AND ${KEPT} AND ${OPENS('$2')}`, [n, hash(key)]) : { rows: [] };
    if (!i) throw fail('This issue can only be opened on the device that reported it, or with its private link.', 404);
    return n;
  }
  const view = `CASE WHEN kind = 'chat' THEN 'CHAT-' || lpad((id - ${CHATS})::text, greatest(3, length((id - ${CHATS})::text)), '0')
      ELSE 'ISS-' || lpad(id::text, greatest(3, length(id::text)), '0') END AS id, status, product, ${ISO('created_at')} AS created, ${ISO('updated_at')} AS updated,
    ${ISO("(resolved_at + interval '7 days')")} AS deletes`;

  pub.post('/', guard(async (req, res) => {
    const b = await jsonBody(req, MAX_BODY);
    const phone = phoneOf(b.whatsapp), text = textOf(b.message), file = sentFile(b);
    if (text.length < 5) throw fail('Tell us what went wrong in a few words.');
    await limited(req, 'ISN_', 5, 600);
    if (file) await limitFile(req);
    const key = crypto.randomBytes(16).toString('base64url');
    const n = await change(async c => {
      const { rows: [seen] } = await c.query(`SELECT count(*)::int AS n FROM issues WHERE kind = 'issue' AND whatsapp = $1 AND created_at > now() - interval '1 day'`, [phone]);
      if (seen.n >= 10) throw fail('Too many new issues today. Please continue in one you already opened, or message us on WhatsApp.', 429);
      const want = String(b.product || '').slice(0, 120);
      const { rows: [p] } = want ? await c.query('SELECT name FROM products WHERE name = $1 LIMIT 1', [want]) : { rows: [] };
      const { rows: [i] } = await c.query(`INSERT INTO issues(key_hash, whatsapp, product, rev) VALUES ($1, $2, $3, nextval('issues_rev')) RETURNING id`, [hash(key), phone, p ? p.name : '']);
      await addMessage(c, i.id, 'customer', text, file);
      await log(c, 'NEW_ISSUE', `${idText(i.id)}${p ? ' · ' + p.name : ''} · ${text.replace(/\s+/g, ' ').slice(0, 90)}`);
      return i.id;
    });
    res.json({ ok: true, id: idText(n), key });
  }));
  /** Company accounts only. A wrong company, a personal account and someone else's order all get the same answer. */
  pub.post('/invoice', guard(async (req, res) => {
    const b = await jsonBody(req, 2e4), one = (v, max) => textOf(v).replace(/\s+/g, ' ').slice(0, max);
    const who = one(b.company, 40), order = one(b.order, 40).toUpperCase(), name = one(b.name, 120), note = textOf(b.note);
    if (!who) throw fail('Enter your company CID or phone number.');
    if (!order) throw fail('Choose the order this invoice is for.');
    if (name.length < 2) throw fail('Enter the company name to put on the invoice.');
    if (note.length > 1000) throw fail('Please keep the note under 1000 characters.');
    await limited(req, 'ISV_', 10, 600);
    const phone = /^cid/i.test(who) ? '' : who.replace(/\D/g, '').slice(-10);
    const { rows: cos } = await getPool().query(`SELECT cid, whatsapp FROM customers WHERE type = 'Company'
        AND (upper(cid) = upper($1) OR (length($2) = 10 AND right(regexp_replace(whatsapp, '\\D', '', 'g'), 10) = $2)) LIMIT 5`, [who, phone]);
    // Login codes (lib/otp.js): a protected company asks from a signed-in browser. Checked before the order, so the answer says nothing about it.
    for (const cid of cos.length ? cos.map(x => x.cid) : ['']) if (await lockedFor(req, cid)) throw fail('Log in with a code first. This account is protected.', 401);
    const { rows: [o] } = await getPool().query(`SELECT cid, order_id, product FROM (
        SELECT cid, order_id, request_id AS ref, product, 1 AS k FROM requests UNION ALL SELECT cid, order_id, invoice_id, '', 2 FROM invoices) o
      WHERE cid = ANY($1) AND order_id <> '' AND $2 IN (upper(order_id), upper(ref)) ORDER BY k LIMIT 1`, [cos.map(x => x.cid), order]);
    if (!o) throw fail('We couldn’t find that order on a company account. Check the CID and Order ID, or ask us on WhatsApp.', 404);
    const key = crypto.randomBytes(16).toString('base64url');
    const n = await change(async c => {
      const { rows: [had] } = await c.query(`SELECT id FROM issues WHERE topic = 'invoice' AND order_id = $1 AND status <> 'Resolved' LIMIT 1`, [o.order_id]);
      if (had) throw Object.assign(fail(`An invoice request for this order is already open: ${idText(had.id)}.`, 409), { id: idText(had.id) });
      const { rows: [seen] } = await c.query(`SELECT count(*)::int AS n FROM issues WHERE topic = 'invoice' AND cid = $1 AND created_at > now() - interval '1 day'`, [o.cid]);
      if (seen.n >= 20) throw fail('Too many invoice requests today. Please ask us on WhatsApp.', 429);
      const { rows: [i] } = await c.query(`INSERT INTO issues(key_hash, whatsapp, product, topic, cid, order_id, rev) VALUES ($1, $2, $3, 'invoice', $4, $5, nextval('issues_rev')) RETURNING id`,
        [hash(key), phoneOf(cos.find(x => x.cid === o.cid).whatsapp), o.product, o.cid, o.order_id]);
      await addMessage(c, i.id, 'customer', `Please send the official invoice for order ${o.order_id}.\nCompany name on the invoice: ${name}${note ? '\nNote: ' + note : ''}`, null);
      await log(c, 'NEW_ISSUE', `${idText(i.id)} · Official invoice · ${o.order_id} · ${name}`);
      return i.id;
    });
    res.json({ ok: true, id: idText(n), key });
  }));
  /** The number comes from the account, never from the visitor. Nothing here says whether another chat exists. */
  pub.post('/chat', guard(async (req, res) => {
    const b = await jsonBody(req, MAX_BODY), text = textOf(b.message), file = sentFile(b);
    if (!text && !file) throw fail('Type a message first.');
    await limited(req, 'ISN_', 5, 600);
    if (file) await limitFile(req);
    const { rows: [who] } = await getPool().query('SELECT whatsapp FROM customers WHERE cid = $1', [String(b.cid || '').slice(0, 40)]);
    if (!who) throw fail('Please log in again to start a chat.', 404);
    const phone = phoneOf(who.whatsapp), key = crypto.randomBytes(16).toString('base64url');
    const n = await change(async c => {
      const { rows: [seen] } = await c.query(`SELECT count(*)::int AS n FROM issues WHERE kind = 'chat' AND whatsapp = $1 AND created_at > now() - interval '1 day'`, [phone]);
      if (seen.n >= 5) throw fail('Too many new chats today. Please message us on WhatsApp.', 429);
      const id = await newChat(c, phone, hash(key));
      await addMessage(c, id, 'customer', text, file);
      await log(c, 'ISSUE_REPLY', `${idText(id)} · Personal chat · ${lineOf(text, file).slice(0, 90)}`);
      return id;
    });
    res.json({ ok: true, id: idText(n), key, phone });
  }));
  pub.post('/mine', guard(async (req, res) => {
    const b = await jsonBody(req, 2e4);
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 50).map(x => ({ n: idNum(x && x.id), h: hash(String(x && x.key || '').slice(0, 64)) })).filter(x => x.n);
    const { rows } = items.length ? await getPool().query(`SELECT ${view}, topic, order_id AS "order", preview, preview_from AS "previewFrom", last_staff > customer_seen AS unread,
        (SELECT count(*) FROM issue_messages m WHERE m.issue_id = issues.id AND m.sender = 'support' AND m.id > customer_seen)::int AS "unreadN", CASE WHEN kind = 'chat' THEN whatsapp END AS phone
      FROM issues JOIN unnest($1::int[], $2::text[]) AS k(n, h) ON k.n = id AND ${OPENS('k.h')} WHERE ${KEPT} ORDER BY updated_at DESC`, [items.map(x => x.n), items.map(x => x.h)]) : { rows: [] };
    res.json({ ok: true, issues: rows });
  }));
  /** By number alone, so only what a stranger who knows the number may see: never the preview, the key or whose number it is */
  pub.post('/find', guard(async (req, res) => {
    const phone = phoneOf((await jsonBody(req, 1e4)).whatsapp);
    await limited(req, 'ISF_', 20, 600);
    const { rows } = await getPool().query(`SELECT ${view} FROM issues WHERE kind = 'issue' AND whatsapp = $1 AND ${KEPT} ORDER BY issues.updated_at DESC LIMIT 50`, [phone]);
    res.json({ ok: true, issues: rows });
  }));
  pub.get('/:id', guard(async (req, res) => {
    const n = await mine(req), list = await messages(req, n);
    const last = list.reduce((m, x) => x.from === 'customer' ? m : x.id, 0);
    // Asked for only while the chat is open and in front. The new revision shows the admin the second tick.
    if (last && (await getPool().query('SELECT 1 FROM issues WHERE id = $1 AND customer_seen < $2', [n, last])).rows.length)
      await change(async c => {
        // The time each reply was seen, for the admin. Replies seen before this was kept (4.11) stay without one.
        await c.query(`UPDATE issue_messages SET seen_at = now() WHERE issue_id = $1 AND sender = 'support' AND id <= $2 AND id > (SELECT customer_seen FROM issues WHERE id = $1)`, [n, last]);
        await c.query(`UPDATE issues SET customer_seen = $2, rev = nextval('issues_rev') WHERE id = $1 AND customer_seen < $2`, [n, last]);
      });
    const { rows: [issue] } = await getPool().query(`SELECT ${view}, topic, order_id AS "order", admin_seen::int AS seen, CASE WHEN kind = 'chat' THEN whatsapp END AS phone FROM issues WHERE id = $1`, [n]);
    res.json({ ok: true, issue, messages: list });
  }));
  pub.post('/:id/reply', guard(async (req, res) => {
    const n = await mine(req), b = await jsonBody(req, MAX_BODY), text = textOf(b.message), file = sentFile(b);
    if (!text && !file) throw fail('Type a message first.');
    await limited(req, 'ISR_', 40, 600);
    if (file) await limitFile(req);
    await change(async c => {
      const i = await current(c, n);
      await addMessage(c, n, 'customer', text, file);
      if (i.status === 'Resolved') {   // still a problem: back to Open, which also stops the 7 days
        await c.query(`UPDATE issues SET status = 'Open', resolved_at = NULL WHERE id = $1`, [n]);
        await addMessage(c, n, 'system', 'Reopened by a new message');
      }
      await log(c, 'ISSUE_REPLY', `${idText(n)}${n > CHATS ? ' · Personal chat' : i.product ? ' · ' + i.product : ''} · ${lineOf(text, file).slice(0, 90)}`);
    });
    res.json({ ok: true });
  }));
  pub.get('/:id/file/:file', guard(async (req, res) => sendFile(req, res, await mine(req))));

  /* ---------------- admin ---------------- */
  const adm = express.Router();
  const admin = h => guard(async (req, res) => {
    const who = await adminSession(req, res); if (!who) return;
    let n = 0;
    if (req.params.id) {
      n = idNum(req.params.id);
      if (!(n && (await getPool().query('SELECT 1 FROM issues WHERE id = $1 AND ' + KEPT, [n])).rows.length)) throw fail('That issue was not found.', 404);
    }
    await h(req, res, n, who);
  });
  const ROW = `SELECT ${view}, whatsapp, topic, cid, order_id AS "order", preview, preview_from AS "previewFrom", rev::int AS rev, last_customer::int AS "lastCustomer", last_customer > admin_seen AS unread, customer_seen::int AS seen,
    (SELECT count(*) FROM issue_messages m WHERE m.issue_id = issues.id AND m.sender = 'customer' AND m.id > admin_seen)::int AS "unreadN", key_hash <> '' AS self FROM issues`;
  const row = async n => (await getPool().query(ROW + ' WHERE id = $1', [n])).rows[0];

  adm.get('/', admin(async (req, res) => {
    await tidy();
    const { rows } = await getPool().query(`${ROW} WHERE rev > $1 AND ${KEPT} ORDER BY rev`, [Math.max(0, Math.min(2e9, Number(req.query.since) || 0))]);
    const { rows: [all] } = await getPool().query(`SELECT coalesce(array_agg(id), '{}') AS ids FROM issues WHERE ${KEPT}`);   // the panel drops what is no longer here
    res.json({ ok: true, issues: rows, ids: all.ids.map(idText) });
  }));
  adm.post('/chat', admin(async (req, res) => {
    const { rows: [who] } = await getPool().query('SELECT whatsapp FROM customers WHERE cid = $1', [String((await jsonBody(req, 1e4)).cid || '').slice(0, 40)]);
    if (!who) throw fail('That customer was not found.', 404);
    const phone = phoneOf(who.whatsapp);
    const n = await change(async c => {
      const { rows: [had] } = await c.query(`SELECT id FROM issues WHERE kind = 'chat' AND whatsapp = $1 ORDER BY updated_at DESC LIMIT 1`, [phone]);
      return had ? had.id : newChat(c, phone, '');
    });
    res.json({ ok: true, issue: await row(n) });
  }));
  /** Keys are stored hashed and can't be shown again, so every link gets a new one. The newest 20 work. */
  adm.post('/:id/link', admin(async (req, res, n) => {
    const key = crypto.randomBytes(16).toString('base64url');
    await change(async c => { await current(c, n); await c.query('INSERT INTO issue_keys(issue_id, key_hash) VALUES ($1, $2)', [n, hash(key)]);
      await c.query('DELETE FROM issue_keys WHERE issue_id = $1 AND id NOT IN (SELECT id FROM issue_keys WHERE issue_id = $1 ORDER BY id DESC LIMIT 20)', [n]); });
    res.json({ ok: true, key });
  }));
  /** seenAt = { message id: time the customer saw it }, always for the whole chat, as it changes after a message was loaded */
  adm.get('/:id', admin(async (req, res, n) => {
    const { rows: [s] } = await getPool().query(`SELECT coalesce(json_object_agg(id, ${ISO('seen_at')}), '{}') AS at FROM issue_messages WHERE issue_id = $1 AND seen_at IS NOT NULL`, [n]);
    res.json({ ok: true, messages: await messages(req, n), seenAt: s.at, issue: await row(n) });
  }));
  adm.post('/:id/read', admin(async (req, res, n) => {
    const upTo = Math.max(0, Math.min(2e9, Number((await jsonBody(req, 1e4)).upTo) || 0));   // a message that arrived meanwhile stays unread
    await change(c => c.query(`UPDATE issues SET admin_seen = least($2, last_customer), rev = nextval('issues_rev') WHERE id = $1 AND admin_seen < least($2, last_customer)`, [n, upTo]));
    res.json({ ok: true, issue: await row(n) });
  }));
  adm.post('/:id/reply', admin(async (req, res, n, who) => {
    const b = await jsonBody(req, MAX_BODY), text = textOf(b.message), file = fileOf(b.file); if (!text && !file) throw fail('Type a message first.');
    await change(async c => { await current(c, n); await addMessage(c, n, 'support', text, file, who); });
    res.json({ ok: true, messages: await messages(req, n), issue: await row(n) });
  }));
  adm.post('/:id/status', admin(async (req, res, n, who) => {
    const status = String((await jsonBody(req, 1e4)).status || ''); if (n > CHATS || !STATUSES.includes(status)) throw fail('Choose Open, In Progress or Resolved.');
    await change(async c => {
      await current(c, n);
      const { rowCount } = await c.query(`UPDATE issues SET status = $2, resolved_at = CASE WHEN $2 = 'Resolved' THEN now() END WHERE id = $1 AND status <> $2`, [n, status]);
      if (rowCount) await addMessage(c, n, 'system', 'Marked as ' + status, null, who);
    });
    res.json({ ok: true, messages: await messages(req, n), issue: await row(n) });
  }));
  adm.get('/:id/file/:file', admin((req, res, n) => sendFile(req, res, n)));

  return { pub, adm, tidy };
};
