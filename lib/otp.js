'use strict';
/**
 * Customer login with a password or a 4-digit code (one-time password).
 *
 * An account with a password is always protected: its phone number, CID or email alone no longer opens it. Passwords are chosen at sign-up,
 * from the profile after a real login, or with a private link that an admin sends to the customer on WhatsApp (one use, 24 hours).
 * Knowing a number, CID or email is never enough to set one. A new password ends every other login of that account.
 *
 * Who else needs to prove who they are is one setting, app_settings OTP = {"mode":"off"|"demo"|"all","numbers":["8801..."]}, changed in the admin panel
 * (Settings → Login codes). "demo" asks only for the numbers on the list. Phone numbers are never written in this public repository.
 *
 * The rule itself lives in Code.gs (guardCustomer_): every public function that finds a customer by CID, phone or email refuses a
 * protected one unless this browser has a session that opens it. A code sent to a phone proves that number (every account with it); a
 * code sent by email proves that address on that one account. When an admin changes the number or the email, old sessions stop working.
 *
 * Codes go only to the email or phone saved on the account, never to one typed at login. The customer picks between the ways that work
 * (lib/otp-senders.js). On "demo", a code that can't be sent is shown in the signed-in admin panel instead.
 *
 *   POST /api/otp/options  { who, by }    →  { password, ways }   how this account can log in; on "all" the same for every input
 *   POST /api/otp/password { who, by, password }  →  { account }
 *   POST /api/otp/set      { password, token } or { password, cid, current }  →  { account }
 *   POST /api/otp/start    { who, by, way }  →  { id, expires, wait, way }   same answer whether or not there is an account
 *   POST /api/otp/verify   { id, code }   →  { account } or { none: true } (right code, no account yet), and sets the session cookie
 *   POST /api/otp/logout
 *   GET  /api/admin-otp                   →  settings and the codes that are waiting (X-Admin-Token)
 *   POST /api/admin-otp    { mode, numbers }                                (Main admin)
 *   POST /api/admin-otp/link  { cid }     →  { token, phone }   the private link's key; a newer one replaces it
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
const { hashPassword, checkPassword, problem } = require('./passwords');
const { senders } = require('./otp-senders');

const LIFE = 300, WAIT = 30, TRIES = 3, SESSION_DAYS = 30, COOKIE = 'orbix_session';
const PER_HOUR = 5, PER_DAY = 20, WRONG_PER_DAY = 15;   // per phone number. 15 wrong tries a day = 0.15% chance for someone guessing
const LINK_HOURS = 24, PW_WRONG = 10, PW_WINDOW = 900;    // 10 wrong passwords per account in 15 minutes
const SMS_CAP = 100, smsKey = () => 'SMS_' + new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });   // SMS sent per day, all customers together
const NEEDS_CODE = /^Log in first/;               // the message of guardCustomer_ in Code.gs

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
  const { rows } = await getPool().query("SELECT phone, cid, email, password, created_at > now() - interval '15 minutes' AS recent FROM customer_sessions WHERE token_hash = $1 AND expires_at > now()", [hash(t)]);
  return rows[0] || null;
}
/** Same rule as sessionOpens_ in Code.gs */
const opens = (s, c) => !!s && (s.password ? s.cid === c.cid : s.phone ? s.phone === phoneOf(c.whatsapp) : !!s.email && s.cid === c.cid && s.email === String(c.email || '').trim().toLowerCase());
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
  return { mode: ['demo', 'all'].includes(o.mode) ? o.mode : 'off', numbers: (Array.isArray(o.numbers) ? o.numbers : []).map(phoneOf).filter(Boolean), cap: Number.isInteger(o.cap) && o.cap >= 0 ? o.cap : SMS_CAP };
}

const cached = async key => { const { rows } = await getPool().query('SELECT value FROM app_cache WHERE key = $1 AND expires_at > now()', [key]); return rows.length ? rows[0].value : ''; };
/** Every SMS goes through here. Counted before it is sent, so many requests at once can't pass the limit. */
async function sendCode(way, addr, code, cap) {
  if (way === 'phone' && await count(smsKey(), 2 * 86400) > cap) throw new Error('the daily SMS limit was reached');
  try { await senders()[way].send(addr, code, CONFIG.BRAND); }
  catch (e) {
    if (way === 'phone') await getPool().query("INSERT INTO app_cache(key, value, expires_at) VALUES ('SMSFAIL', $1, now() + interval '1 day') ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at", [String(e.message).slice(0, 200)]).catch(() => {});
    throw e;
  }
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
  /** How a code can reach this account now. Without a sending service only the demo numbers can get one, in the admin panel. */
  const waysFor = (set, to) => { const w = Object.keys(senders()); return w.length ? w : set.mode !== 'off' && set.numbers.includes(to.phone) ? ['panel'] : []; };
  const target = async (who, by) => { try { return (await readStore(s => call(s, 'otpTarget_', [who, by]), '')).result; } catch (e) { throw fail(e.message); } };
  const asked = b => { const who = String(b.who || '').trim().slice(0, 120); if (!who) throw fail('Enter your phone number, CID or email.'); return [who, ['cid', 'phone', 'email'].includes(b.by) ? b.by : 'phone']; };
  /** Logs this browser in, and gives the profile */
  const enter = async (req, res, proof, look) => {
    const token = crypto.randomBytes(32).toString('base64url'), old = cookieOf(req);
    await getPool().query(`WITH old AS (DELETE FROM customer_sessions WHERE token_hash = $4)
      INSERT INTO customer_sessions(token_hash, phone, expires_at, cid, email, password) VALUES ($1, $2, now() + make_interval(days => $3), $5, $6, $7)`,
      [hash(token), proof.phone || '', SESSION_DAYS, old ? hash(old) : '', proof.cid || '', proof.email || '', !!proof.password]);
    cookieSet(req, res, token, SESSION_DAYS * 864e5);
    if (!look) return null;
    try { return (await readStore(s => { s.session = proof; return call(s, 'lookupCustomer', look); }, '')).result; }
    catch (e) { if (!/^No customer found/.test(e.message) && !NEEDS_CODE.test(e.message)) throw e; return null; }
  };

  pub.post('/options', guard(async (req, res) => {
    const b = await jsonBody(req, 1e4), [who, by] = asked(b);
    await limited(req, 'OTO_', 60, 600);
    const set = await settings(), to = await target(who, by), all = set.mode === 'all';
    res.json({ ok: true, password: all || to.locked.length > 0, ways: all || to.needed || b.for === 'password' ? waysFor(set, to) : [] });
  }));

  pub.post('/password', guard(async (req, res) => {
    const b = await jsonBody(req, 1e4), [who, by] = asked(b), pw = String(b.password || '').slice(0, 200);
    if (!pw) throw fail('Type your password.');
    await limited(req, 'OTP_', 20, 600);
    const to = await target(who, by), k = 'PWW_' + crypto.createHash('sha256').update('orbix-pw:' + (to.cid || to.phone || by + ':' + who.toLowerCase())).digest('hex').slice(0, 32);
    // Counted before the check, so many tries at once can't slip through; a right password starts the count again
    if (await count(k, PW_WINDOW) > PW_WRONG) throw fail('Too many wrong passwords. Please wait 15 minutes and try again.', 429);
    const { rows } = await getPool().query('SELECT cid, hash FROM customer_passwords WHERE cid = ANY($1) ORDER BY cid LIMIT 3', [Array.from(to.locked)]);   // more than one when a family shares a phone number
    let cid = '';
    for (const r of rows.length ? rows : [{ cid: '', hash: '' }]) if (await checkPassword(pw, r.hash)) { cid = r.cid; break; }
    if (!cid) throw fail('These details and password don’t match. Please try again.');
    await getPool().query('DELETE FROM app_cache WHERE key = $1', [k]);
    const account = await enter(req, res, { cid, password: true }, [cid, 'cid']);
    if (!account) throw fail('These details and password don’t match. Please try again.');
    res.json({ ok: true, account });
  }));

  /** Sets or changes a password. Proof is the private link, or a real login: with the current password when there is one, unless a code was used in the last 15 minutes ("Forgot password"). */
  pub.post('/set', guard(async (req, res) => {
    const b = await jsonBody(req, 1e4), pw = String(b.password || ''), token = String(b.token || '').slice(0, 64);
    await limited(req, 'OTS_', 20, 600);
    const dead = () => fail('This link has expired or was already used. Ask us on WhatsApp for a new one.', 410);
    let cid = String(b.cid || '').slice(0, 40);
    if (token) {
      const { rows: [l] } = await getPool().query('SELECT cid FROM password_links WHERE token_hash = $1 AND expires_at > now()', [hash(token)]);
      if (!l) throw dead();
      cid = l.cid;
    }
    const { rows: [c] } = await getPool().query('SELECT c.cid, c.name, c.whatsapp, c.email, p.hash FROM customers c LEFT JOIN customer_passwords p ON p.cid = c.cid WHERE c.cid = $1', [cid]);
    if (token ? !c : true) {
      const s = await session(req);
      if (token || !c || !opens(s, c)) throw token ? dead() : fail('Log in first. This account is protected.', 401);
      if (c.hash && (s.password || !s.recent)) {
        const k = 'PWC_' + crypto.createHash('sha256').update('orbix-pw:' + cid).digest('hex').slice(0, 32);
        if (await count(k, PW_WINDOW) > PW_WRONG) throw fail('Too many wrong passwords. Please wait 15 minutes and try again.', 429);
        if (!(await checkPassword(String(b.current || '').slice(0, 200), c.hash))) throw fail('Your current password isn’t right.');
        await getPool().query('DELETE FROM app_cache WHERE key = $1', [k]);
      }
    }
    const bad = problem(pw, [c.whatsapp, c.email, c.cid, c.name]); if (bad) throw fail(bad);
    const h = await hashPassword(pw), db = await getPool().connect();
    try {
      await db.query('BEGIN');
      // One use: whoever deletes the link is the one who may set the password. A link made for an older number no longer works.
      if (token && !(await db.query('DELETE FROM password_links WHERE token_hash = $1 AND expires_at > now() AND phone = $2 RETURNING 1', [hash(token), phoneOf(c.whatsapp)])).rows.length) throw dead();
      await db.query('INSERT INTO customer_passwords(cid, hash) VALUES ($1, $2) ON CONFLICT (cid) DO UPDATE SET hash = EXCLUDED.hash, set_at = now()', [cid, h]);
      await db.query("DELETE FROM customer_sessions WHERE cid = $1 OR (phone <> '' AND phone = $2)", [cid, phoneOf(c.whatsapp)]);
      await db.query('DELETE FROM password_links WHERE cid = $1', [cid]);
      await db.query('COMMIT');
    } catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; } finally { db.release(); }
    res.json({ ok: true, account: await enter(req, res, { cid, password: true }, [cid, 'cid']) });
  }));

  pub.post('/start', guard(async (req, res) => {
    const b = await jsonBody(req, 1e4), [who, by] = asked(b);
    await limited(req, 'OTV_', 12, 600);
    await limited(req, 'OTX_', 60, 86400);
    const set = await settings(), to = await target(who, by), ways = waysFor(set, to), way = b.way ? String(b.way) : ways[0];
    if (!ways.includes(way) && (to.needed || b.for === 'password')) throw fail('Codes can’t be sent that way right now. Please log in again.');
    if (way === 'phone' && Number(await cached(smsKey())) >= set.cap) throw fail('We can’t send more codes by SMS today. Please use your password or ask us on WhatsApp.', 429);
    if (!to.needed && b.for !== 'password') throw fail('No code is needed for this account. Please log in again.');
    const about = to.phone || to.cid || by + ':' + who.toLowerCase(), k = keysOf(about);
    if (await count(k.wait, WAIT) > 1) throw fail('A code was made a moment ago. Please wait 30 seconds before asking for another.', 429);
    if (await count(k.hour, 3600) > PER_HOUR || await count(k.day, 86400) > PER_DAY) throw fail('Too many codes for this account. Please try again later or ask us on WhatsApp.', 429);

    const id = crypto.randomBytes(24).toString('base64url'), code = String(crypto.randomInt(0, 10000)).padStart(4, '0');
    const demo = set.mode !== 'off' && set.numbers.includes(to.phone), addr = !to.exists ? '' : way === 'email' ? to.email : way === 'phone' ? to.phone : '';
    // On demo a code that can't be sent goes to the admin panel. Otherwise there is nobody to send to: the answer is the same, and no code will match.
    const panel = !addr && demo && !!to.phone, real = !!addr || panel;
    // A code by email opens that one account; a code to the phone (or the panel) confirms the number
    const proves = way === 'email' && addr ? { phone: '', cid: to.cid, email: addr } : { phone: to.phone, cid: '', email: '' };
    await getPool().query(`WITH gone AS (DELETE FROM login_codes WHERE about = $2 OR expires_at < now() - interval '1 day'), old AS (DELETE FROM customer_sessions WHERE expires_at < now())
      INSERT INTO login_codes(id_hash, about, phone, cid, email, open_cid, shown_phone, code_mac, sealed, note, expires_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now() + make_interval(secs => $11))`,
      [hash(id), about, proves.phone, proves.cid, proves.email, to.cid, to.phone, real ? mac(id, code) : '', panel ? seal(code) : '',
        !panel ? '' : way === 'panel' ? 'No sending service is set up yet' : to.exists ? 'No email saved on this account' : 'No account with this number', LIFE]);
    // Sent after the answer has gone out, so how long the answer takes doesn't tell whether there is an account
    if (addr) waitUntil(sendCode(way, addr, code, set.cap).catch(async e => {
      console.error('[otp] not sent: ' + (e && e.message));
      if (demo) await getPool().query("UPDATE login_codes SET sealed = $2, note = $3 WHERE id_hash = $1", [hash(id), seal(code), way === 'phone' ? 'The SMS could not be sent' : 'The email could not be sent']);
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
    await getPool().query('DELETE FROM app_cache WHERE key = ANY($1)', [Object.values(k)]);
    const account = await enter(req, res, { phone: c.phone, cid: c.cid, email: c.email }, c.open_cid ? [c.open_cid, 'cid'] : [c.phone, 'phone']);
    res.json(account ? { ok: true, account } : { ok: true, none: true });
  }));

  pub.post('/logout', guard(async (req, res) => {
    const t = cookieOf(req);
    if (t) { await getPool().query('DELETE FROM customer_sessions WHERE token_hash = $1', [hash(t)]); cookieSet(req, res, '', 0); }
    res.json({ ok: true });
  }));

  /* ---------- admin ---------- */
  const adm = express.Router();
  adm.post('/link', guard(async (req, res) => {
    const who = await adminSession(req, res); if (!who) return;
    const { rows: [c] } = await getPool().query('SELECT cid, whatsapp FROM customers WHERE cid = $1', [String((await jsonBody(req, 1e4)).cid || '').slice(0, 40)]);
    if (!c) throw fail('That customer was not found.', 404);
    const token = crypto.randomBytes(24).toString('hex');   // letters and digits only: chat apps leave a - or _ at the end out of the link
    await getPool().query(`INSERT INTO password_links(cid, token_hash, phone, admin_id, expires_at) VALUES ($1, $2, $3, $4, now() + make_interval(hours => $5))
      ON CONFLICT (cid) DO UPDATE SET token_hash = EXCLUDED.token_hash, phone = EXCLUDED.phone, admin_id = EXCLUDED.admin_id, expires_at = EXCLUDED.expires_at`, [c.cid, hash(token), phoneOf(c.whatsapp), who, LINK_HOURS]);
    await getPool().query(`INSERT INTO activity_log(time, actor, action, details) VALUES (now() AT TIME ZONE $1, $2, 'PASSWORD_LINK', $3)`, [process.env.TZ || 'Asia/Dhaka', who, c.cid]).catch(() => {});
    res.json({ ok: true, token, phone: phoneOf(c.whatsapp), hours: LINK_HOURS });
  }));
  adm.get('/customer/:cid', guard(async (req, res) => {
    if (!(await adminSession(req, res))) return;
    const { rows: [p] } = await getPool().query('SELECT 1 FROM customer_passwords WHERE cid = $1', [String(req.params.cid).slice(0, 40)]);
    res.json({ ok: true, password: !!p });
  }));
  const state = async who => {
    const [set, codes, me] = await Promise.all([settings(),
      getPool().query(`SELECT id::int AS id, shown_phone AS phone, note, sealed, tries, greatest(0, extract(epoch FROM expires_at - now()))::int AS left FROM login_codes
        WHERE sealed <> '' AND expires_at > now() AND tries < $1 ORDER BY id DESC LIMIT 5`, [TRIES]),
      getPool().query('SELECT role FROM admins WHERE id = $1', [who])]);
    const ways = Object.keys(senders());
    // Customers that "Everyone" would lock out until they get a private link: no password, and nothing saved that a code can be sent to
    const { rows: all } = await getPool().query("SELECT cid, name, whatsapp, email, EXISTS (SELECT 1 FROM customer_passwords p WHERE p.cid = c.cid) AS locked FROM customers c WHERE is_demo <> 'true' ORDER BY cid");
    const without = all.filter(c => !c.locked && !(ways.includes('email') && /@/.test(c.email)) && !(ways.includes('phone') && phoneOf(c.whatsapp)));
    const sms = ways.includes('phone') ? { today: Math.min(Number(await cached(smsKey())) || 0, set.cap), error: await cached('SMSFAIL') } : null;
    return { ok: true, ...set, sms, ways, customers: all.length, withPassword: all.filter(c => c.locked).length, without: without.length, list: without.slice(0, 20).map(c => c.cid + ' ' + c.name), main: !!me.rows.length && me.rows[0].role === 'Main',
      codes: codes.rows.map(({ sealed, ...c }) => ({ ...c, code: unseal(sealed) })).filter(c => c.code) };
  };
  adm.get('/', guard(async (req, res) => { const who = await adminSession(req, res); if (who) res.json(await state(who)); }));
  adm.post('/', guard(async (req, res) => {
    const who = await adminSession(req, res); if (!who) return;
    if (!(await state(who)).main) throw fail('Only the Main admin can change this.', 403);
    const b = await jsonBody(req, 1e4), mode = ['off', 'demo', 'all'].includes(b.mode) ? b.mode : null;
    if (!mode) throw fail('Choose Off, Demo or Everyone.');
    const given = (Array.isArray(b.numbers) ? b.numbers : String(b.numbers || '').split(/[,;\n]+/)).map(x => String(x).trim()).filter(Boolean);
    const numbers = [...new Set(given.map(x => phoneOf(x) || (() => { throw fail(x.slice(0, 30) + ' is not a Bangladeshi mobile number.'); })()))];
    if (numbers.length > 20) throw fail('Up to 20 demo numbers.');
    if (mode === 'demo' && !numbers.length) throw fail('Add at least one demo number.');
    const cap = b.cap == null || b.cap === '' ? (await settings()).cap : Number(b.cap);
    if (!Number.isInteger(cap) || cap < 0 || cap > 10000) throw fail('The daily SMS limit must be a number from 0 to 10000.');
    await getPool().query("INSERT INTO app_settings(key, value) VALUES ('OTP', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", [JSON.stringify({ mode, numbers, cap })]);
    res.json(await state(who));
  }));

  /** Sign-up: the password is checked before the account is made, and saved in the same step (Store.newPassword) */
  const signupPassword = async f => {
    f = f || {};
    const bad = f.password ? problem(f.password, [f.whatsapp, f.email, f.name]) : 'Choose a password with at least 8 characters. If you don’t see the password box, reload the page.';
    if (bad) throw new Error(bad);
    return hashPassword(f.password);
  };
  /** A new account is logged in at once, except where a code must confirm it first */
  const afterSignup = async (req, res, cid) => {
    const { mode, numbers } = await settings(), { rows: [c] } = await getPool().query('SELECT whatsapp FROM customers WHERE cid = $1', [cid]);
    if (mode === 'all' ? Object.keys(senders()).length : mode === 'demo' && numbers.includes(phoneOf(c.whatsapp))) return;
    await enter(req, res, { cid, password: true });
  };
  /** Passwords and links of customers that were deleted */
  const tidy = () => getPool().query('WITH l AS (DELETE FROM password_links WHERE expires_at < now() OR cid NOT IN (SELECT cid FROM customers)) DELETE FROM customer_passwords WHERE cid NOT IN (SELECT cid FROM customers)');

  return { pub, adm, session, opens, phoneOf, settings, signupPassword, afterSignup, tidy };
};
