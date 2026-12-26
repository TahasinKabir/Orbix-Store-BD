'use strict';
/**
 * Customer login with a 4-digit code (one-time password).
 *
 * Who needs a code is one setting, app_settings OTP = {"mode":"off"|"demo"|"all","numbers":["8801..."]}, changed in the admin panel
 * (Settings → Login codes). "demo" asks only for the numbers on the list. Phone numbers are never written in this public repository.
 *
 * The rule itself lives in Code.gs (guardCustomer_): every public function that finds a customer by CID, phone or email refuses a
 * protected one unless this browser has a session that opens it. A code sent to a phone proves that number (every account with it); a
 * code sent by email proves that address on that one account. When an admin changes the number or the email, old sessions stop working.
 *
 * Codes go only to the email or phone saved on the account, never to one typed at login. The customer picks between the ways that work
 * (lib/otp-senders.js). On "demo", a code that can't be sent is shown in the signed-in admin panel instead.
 *
 *   GET  /api/otp/ways                    →  { ways: ['email', 'phone'] }   which of them work now; the same for everyone
 *   POST /api/otp/start    { who, by, way }  →  { id, expires, wait, way }   same answer whether or not there is an account
 *   POST /api/otp/verify   { id, code }   →  { account } or { none: true } (right code, no account yet), and sets the session cookie
 *   POST /api/otp/logout
 *   GET  /api/admin-otp                   →  settings and the codes that are waiting (X-Admin-Token)
 *   POST /api/admin-otp    { mode, numbers }                                (Main admin)
 *
 * A code: random, 5 minutes, 3 tries, one use, and a new one ends the one before. It is stored as an HMAC whose key is not in the
 * database, because the 10,000 possible codes of a plain hash can be tried in no time. A code for the admin panel is also kept
 * encrypted with such a key, and deleted when it is used or replaced.
 */
const crypto = require('crypto');
const express = require('express');
const { getPool, ensureSchema, readStore } = require('./db');
const { waitUntil } = require('@vercel/functions');
const { call, CONFIG } = require('./runtime');
const { senders } = require('./otp-senders');

const LIFE = 300, WAIT = 30, TRIES = 3, SESSION_DAYS = 30, COOKIE = 'orbix_session';
const PER_HOUR = 5, PER_DAY = 20, WRONG_PER_DAY = 15;   // per phone number. 15 wrong tries a day = 0.15% chance for someone guessing
const NEEDS_CODE = /^Log in with a code/;               // the message of guardCustomer_ in Code.gs

const fail = (msg, code) => Object.assign(new Error(msg), { shown: true, code: code || 400 });
const secret = use => crypto.createHash('sha256').update('orbix-otp|' + use + '|' + (process.env.OTP_SECRET || process.env.DATABASE_URL || process.env.POSTGRES_URL)).digest();
const mac = (id, code) => crypto.createHmac('sha256', secret('code')).update(id + ':' + code).digest('hex');
const hash = v => crypto.createHash('sha256').update('orbix-session:' + v).digest('hex');
function seal(text) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', secret('panel'), iv);
  return Buffer.concat([iv, c.update(text, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
}
function unseal(v) {
  try {
    const b = Buffer.from(v, 'base64'), d = crypto.createDecipheriv('aes-256-gcm', secret('panel'), b.subarray(0, 12));
    d.setAuthTag(b.subarray(-16)); return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
  } catch (e) { return ''; }
}
/** Any way of writing a Bangladeshi mobile number → 8801XXXXXXXXX. Same rule as otpPhone_ in Code.gs. '' = not one. */
const phoneOf = v => { const m = /^(?:00)?(?:88)?0?(1[3-9]\d{8})$/.exec(String(v || '').replace(/\D/g, '')); return m ? '880' + m[1] : ''; };

/* ---------- session ---------- */
function cookieOf(req) {
  const m = new RegExp('(?:^|;\\s*)' + COOKIE + '=([\\w-]{43})(?:;|$)').exec(req.get('cookie') || '');
  return m ? m[1] : '';
}
/** What this browser has confirmed with a code: { phone } or { cid, email }, or null. Costs nothing for visitors without the cookie. */
async function session(req) {
  const t = cookieOf(req); if (!t) return null;
  const { rows } = await getPool().query('SELECT phone, cid, email FROM customer_sessions WHERE token_hash = $1 AND expires_at > now()', [hash(t)]);
  return rows[0] || null;
}
/** Same rule as sessionOpens_ in Code.gs */
const opens = (s, c) => !!s && (s.phone ? s.phone === phoneOf(c.whatsapp) : !!s.email && s.cid === c.cid && s.email === String(c.email || '').trim().toLowerCase());
const cookieSet = (req, res, value, age) => res.cookie(COOKIE, value, { httpOnly: true, secure: req.protocol === 'https', sameSite: 'lax', path: '/api', maxAge: age });

/* ---------- limits ---------- */
/** Counts one more use of `key` and gives the total since its window started (one statement, so parallel requests can't slip through) */
async function count(key, sec) {
  const { rows } = await getPool().query(`INSERT INTO app_cache AS a (key, value, expires_at) VALUES ($1, '1', now() + make_interval(secs => $2))
    ON CONFLICT (key) DO UPDATE SET value = CASE WHEN a.expires_at > now() THEN (a.value::int + 1)::text ELSE '1' END,
      expires_at = CASE WHEN a.expires_at > now() THEN a.expires_at ELSE EXCLUDED.expires_at END RETURNING value::int AS n`, [key, sec]);
  return rows[0].n;
}
const keysOf = t => { const h = crypto.createHash('sha256').update('orbix-otp:' + t).digest('hex').slice(0, 32); return { wait: 'OTC_' + h, hour: 'OTH_' + h, day: 'OTD_' + h, wrong: 'OTW_' + h }; };

async function settings() {
  const { rows } = await getPool().query("SELECT value FROM app_settings WHERE key = 'OTP'");
  let o = {}; try { o = JSON.parse(rows[0].value) || {}; } catch (e) {}
  return { mode: ['demo', 'all'].includes(o.mode) ? o.mode : 'off', numbers: (Array.isArray(o.numbers) ? o.numbers : []).map(phoneOf).filter(Boolean) };
}

module.exports = function otp({ jsonBody, adminSession, limitVisitor }) {
  const guard = h => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try { await ensureSchema(); await h(req, res); }
    catch (e) {
      if (!e.shown) console.error('[otp] ' + (e && e.message));
      if (!res.headersSent) res.status(e.shown ? e.code : 500).json({ ok: false, error: e.shown ? e.message : 'Something went wrong. Please try again.' });
    }
  };
  const limited = (req, prefix, max, sec) => limitVisitor(req, prefix, max, sec).catch(e => { throw fail(e.message, 429); });

  const pub = express.Router();
  const waysNow = () => { const w = Object.keys(senders()); return w.length ? w : ['panel']; };
  pub.get('/ways', guard(async (req, res) => res.json({ ok: true, ways: waysNow() })));
  pub.post('/start', guard(async (req, res) => {
    const b = await jsonBody(req, 1e4), who = String(b.who || '').trim().slice(0, 120), by = ['cid', 'phone', 'email'].includes(b.by) ? b.by : 'phone';
    if (!who) throw fail('Enter your phone number, CID or email.');
    const ways = waysNow(), way = b.way ? String(b.way) : ways[0];
    if (!ways.includes(way)) throw fail('Codes can’t be sent that way right now. Please log in again.');
    await limited(req, 'OTV_', 12, 600);
    await limited(req, 'OTX_', 60, 86400);
    let to;
    try { to = (await readStore(s => call(s, 'otpTarget_', [who, by]), '')).result; } catch (e) { throw fail(e.message); }
    if (!to.needed) throw fail('No code is needed for this account. Please log in again.');
    const about = to.phone || to.cid || by + ':' + who.toLowerCase(), k = keysOf(about);
    if (await count(k.wait, WAIT) > 1) throw fail('A code was made a moment ago. Please wait 30 seconds before asking for another.', 429);
    if (await count(k.hour, 3600) > PER_HOUR || await count(k.day, 86400) > PER_DAY) throw fail('Too many codes for this account. Please try again later or ask us on WhatsApp.', 429);

    const id = crypto.randomBytes(24).toString('base64url'), code = String(crypto.randomInt(0, 10000)).padStart(4, '0');
    const demo = (await settings()).mode === 'demo', addr = !to.exists ? '' : way === 'email' ? to.email : way === 'phone' ? to.phone : '';
    // On demo a code that can't be sent goes to the admin panel. Otherwise there is nobody to send to: the answer is the same, and no code will match.
    const panel = !addr && demo && !!to.phone, real = !!addr || panel;
    // A code by email opens that one account; a code to the phone (or the panel) confirms the number
    const proves = way === 'email' && addr ? { phone: '', cid: to.cid, email: addr } : { phone: to.phone, cid: '', email: '' };
    await getPool().query(`WITH gone AS (DELETE FROM login_codes WHERE about = $2 OR expires_at < now() - interval '1 day'), old AS (DELETE FROM customer_sessions WHERE expires_at < now())
      INSERT INTO login_codes(id_hash, about, phone, cid, email, open_cid, shown_phone, code_mac, sealed, note, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now() + make_interval(secs => $11))`,
      [hash(id), about, proves.phone, proves.cid, proves.email, to.cid, to.phone, real ? mac(id, code) : '', panel ? seal(code) : '',
        !panel ? '' : way === 'panel' ? 'Email is not set up yet' : to.exists ? 'No email saved on this account' : 'No account with this number', LIFE]);
    // Sent after the answer has gone out, so how long the answer takes doesn't tell whether there is an account
    if (addr) waitUntil(senders()[way].send(addr, code, CONFIG.BRAND).catch(async e => {
      console.error('[otp] not sent: ' + (e && e.message));
      if (demo) await getPool().query("UPDATE login_codes SET sealed = $2, note = 'The email could not be sent' WHERE id_hash = $1", [hash(id), seal(code)]);
    }).catch(e => console.error('[otp] ' + e.message)));
    res.json({ ok: true, id, expires: LIFE, wait: WAIT, way });
  }));

  pub.post('/verify', guard(async (req, res) => {
    const b = await jsonBody(req, 1e4), id = String(b.id || '').slice(0, 64), code = String(b.code || '').trim();
    if (!/^\d{4}$/.test(code)) throw fail('Type the 4 digits of your code.');
    await limited(req, 'OTT_', 30, 600);
    const again = () => fail('This code no longer works. Please get a new one.', 410);
    const { rows: [c] } = await getPool().query('UPDATE login_codes SET tries = tries + 1 WHERE id_hash = $1 AND expires_at > now() AND tries < $2 RETURNING about, phone, cid, email, open_cid, code_mac, tries', [hash(id), TRIES]);
    if (!c) throw again();
    const k = keysOf(c.about);
    const { rows: [w] } = await getPool().query('SELECT value::int AS n FROM app_cache WHERE key = $1 AND expires_at > now()', [k.wrong]);
    if (w && w.n >= WRONG_PER_DAY) throw fail('Too many wrong codes today. Please ask us on WhatsApp to log in.', 429);
    const given = Buffer.from(mac(id, code)), right = Buffer.from(c.code_mac);
    if (given.length !== right.length || !crypto.timingSafeEqual(given, right)) {
      await count(k.wrong, 86400);
      const left = TRIES - c.tries;
      if (left < 1) { await getPool().query("UPDATE login_codes SET sealed = '' WHERE id_hash = $1", [hash(id)]); throw fail('That code isn’t right, and it was the last try. Please get a new one.', 410); }
      throw fail(`That code isn’t right. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
    }
    if (!(await getPool().query('DELETE FROM login_codes WHERE id_hash = $1 RETURNING 1', [hash(id)])).rows.length) throw again();   // one use, also when sent twice at once
    const token = crypto.randomBytes(32).toString('base64url'), old = cookieOf(req);
    await getPool().query(`WITH old AS (DELETE FROM customer_sessions WHERE token_hash = $4), n AS (DELETE FROM app_cache WHERE key = ANY($5))
      INSERT INTO customer_sessions(token_hash, phone, expires_at, cid, email) VALUES ($1, $2, now() + make_interval(days => $3), $6, $7)`,
      [hash(token), c.phone, SESSION_DAYS, old ? hash(old) : '', Object.values(k), c.cid, c.email]);
    cookieSet(req, res, token, SESSION_DAYS * 864e5);
    let account = null;
    try { account = (await readStore(s => { s.session = c; return call(s, 'lookupCustomer', c.open_cid ? [c.open_cid, 'cid'] : [c.phone, 'phone']); }, '')).result; }
    catch (e) { if (!/^No customer found/.test(e.message) && !NEEDS_CODE.test(e.message)) throw e; }
    res.json(account ? { ok: true, account } : { ok: true, none: true });
  }));

  pub.post('/logout', guard(async (req, res) => {
    const t = cookieOf(req);
    if (t) { await getPool().query('DELETE FROM customer_sessions WHERE token_hash = $1', [hash(t)]); cookieSet(req, res, '', 0); }
    res.json({ ok: true });
  }));

  /* ---------- admin ---------- */
  const adm = express.Router();
  const state = async who => {
    const [set, codes, me] = await Promise.all([settings(),
      getPool().query(`SELECT id::int AS id, shown_phone AS phone, note, sealed, tries, greatest(0, extract(epoch FROM expires_at - now()))::int AS left FROM login_codes
        WHERE sealed <> '' AND expires_at > now() AND tries < $1 ORDER BY id DESC LIMIT 5`, [TRIES]),
      getPool().query('SELECT role FROM admins WHERE id = $1', [who])]);
    const ways = Object.keys(senders());
    // Customers that "Everyone" would lock out: nothing saved that a code can be sent to
    const { rows: all } = await getPool().query("SELECT cid, name, whatsapp, email FROM customers WHERE is_demo <> 'true' ORDER BY cid");
    const without = all.filter(c => !(ways.includes('email') && /@/.test(c.email)) && !(ways.includes('phone') && phoneOf(c.whatsapp)));
    return { ok: true, ...set, ways, customers: all.length, without: without.length, list: without.slice(0, 20).map(c => c.cid + ' ' + c.name), main: !!me.rows.length && me.rows[0].role === 'Main',
      codes: codes.rows.map(({ sealed, ...c }) => ({ ...c, code: unseal(sealed) })).filter(c => c.code) };
  };
  adm.get('/', guard(async (req, res) => { const who = await adminSession(req, res); if (who) res.json(await state(who)); }));
  adm.post('/', guard(async (req, res) => {
    const who = await adminSession(req, res); if (!who) return;
    if (!(await state(who)).main) throw fail('Only the Main admin can change this.', 403);
    const b = await jsonBody(req, 1e4), mode = ['off', 'demo', 'all'].includes(b.mode) ? b.mode : null;
    if (!mode) throw fail('Choose Off, Demo or Everyone.');
    if (mode === 'all' && !Object.keys(senders()).length) throw fail('Set up email first. Without it, customers could not get their codes.');
    const given = (Array.isArray(b.numbers) ? b.numbers : String(b.numbers || '').split(/[,;\n]+/)).map(x => String(x).trim()).filter(Boolean);
    const numbers = [...new Set(given.map(x => phoneOf(x) || (() => { throw fail(x.slice(0, 30) + ' is not a Bangladeshi mobile number.'); })()))];
    if (numbers.length > 20) throw fail('Up to 20 demo numbers.');
    if (mode === 'demo' && !numbers.length) throw fail('Add at least one demo number.');
    await getPool().query("INSERT INTO app_settings(key, value) VALUES ('OTP', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [JSON.stringify({ mode, numbers })]);
    res.json(await state(who));
  }));

  return { pub, adm, session, opens, phoneOf, settings };
};
