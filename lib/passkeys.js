'use strict';
/**
 * Admin sign-in with a passkey (fingerprint, Face ID, Windows Hello) — WebAuthn.
 * An admin first logs in with their password, then adds the device in Settings. The login page can then
 * sign in with the fingerprint alone (a discoverable passkey: no Admin ID needed). Password login stays.
 *
 * Passkeys belong to one web address (the browser ties them to the domain), so a device added on
 * orbixbd.vercel.app signs in there only. Credentials live in table admin_passkeys; one-time challenges
 * live in app_cache for 5 minutes.
 */
const crypto = require('crypto');
const express = require('express');
const { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions,
  verifyAuthenticationResponse } = require('@simplewebauthn/server');
const { getPool, ensureSchema, withStore } = require('./db');
const { call, CONFIG } = require('./runtime');

const DDL = `CREATE TABLE IF NOT EXISTS admin_passkeys (
  id text PRIMARY KEY, admin_id text NOT NULL, public_key bytea NOT NULL, counter bigint NOT NULL DEFAULT 0,
  transports text NOT NULL DEFAULT '', name text NOT NULL DEFAULT '', rp_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(), last_used timestamptz);
CREATE INDEX IF NOT EXISTS admin_passkeys_admin ON admin_passkeys (admin_id);`;
let ready = null;
const schema = () => (ready = ready || ensureSchema().then(() => getPool().query(DDL)).catch(e => { ready = null; throw e; }));

/* The page's own address: passkeys are scoped to it. */
const rpOf = req => { const host = String(req.get('host') || '').split(':')[0].toLowerCase(); return { rpID: host, origin: `${req.protocol}://${req.get('host')}` }; };

async function cacheSet(key, value, sec) {
  await getPool().query(`INSERT INTO app_cache(key, value, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3))
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at`, [key, value, sec]);
}
async function cacheTake(key) {   // one use only
  const { rows } = await getPool().query('DELETE FROM app_cache WHERE key = $1 RETURNING value, expires_at > now() AS live', [key]);
  return rows.length && rows[0].live ? rows[0].value : null;
}
async function adminOf(req) {
  const token = String(req.get('x-admin-token') || '').trim().slice(0, 200);
  if (!token) return null;
  const { rows } = await getPool().query('SELECT value FROM app_cache WHERE key = $1 AND expires_at > now()', ['S_' + token]);
  return rows.length ? { id: rows[0].value, token } : null;
}
/** Short device label from the browser's user agent, e.g. "iPhone · Safari". */
function deviceName(ua) {
  ua = String(ua || '');
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac'
    : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return br ? os + ' · ' + br : os;
}

const router = express.Router();
router.use(express.json({ limit: '64kb' }));
const fail = (res, code, msg) => res.status(code).json({ ok: false, error: msg });
const guard = h => async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try { await schema(); await h(req, res); }
  catch (e) { console.error('[passkey] ' + (e && e.message)); fail(res, 400, e && e.message ? e.message : 'Passkey error'); }
};

/* ---------- add this device (admin is logged in) ---------- */
router.post('/register-options', guard(async (req, res) => {
  const me = await adminOf(req); if (!me) return fail(res, 401, 'SESSION_EXPIRED');
  const { rpID } = rpOf(req);
  const { rows } = await getPool().query('SELECT id, transports FROM admin_passkeys WHERE admin_id = $1 AND rp_id = $2', [me.id, rpID]);
  const options = await generateRegistrationOptions({
    rpName: (CONFIG.BRAND || 'Orbix') + ' Admin', rpID, userName: me.id, userDisplayName: me.id,
    userID: crypto.createHash('sha256').update('orbix-admin:' + me.id).digest().subarray(0, 16),
    attestationType: 'none',
    excludeCredentials: rows.map(r => ({ id: r.id, transports: r.transports ? r.transports.split(',') : undefined })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required', authenticatorAttachment: 'platform' },
    preferredAuthenticatorType: 'localDevice',
  });
  await cacheSet('PKR_' + me.token, options.challenge, 300);
  res.json({ ok: true, options });
}));
router.post('/register', guard(async (req, res) => {
  const me = await adminOf(req); if (!me) return fail(res, 401, 'SESSION_EXPIRED');
  const expectedChallenge = await cacheTake('PKR_' + me.token);
  if (!expectedChallenge) return fail(res, 400, 'That took too long. Please try again.');
  const { rpID, origin } = rpOf(req);
  const v = await verifyRegistrationResponse({ response: req.body.response, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
  if (!v.verified || !v.registrationInfo) return fail(res, 400, 'This device could not be added.');
  const c = v.registrationInfo.credential;
  const name = String(req.body.name || '').trim().slice(0, 60) || deviceName(req.get('user-agent'));
  await getPool().query(`INSERT INTO admin_passkeys(id, admin_id, public_key, counter, transports, name, rp_id) VALUES ($1,$2,$3,$4,$5,$6,$7)
    ON CONFLICT (id) DO NOTHING`, [c.id, me.id, Buffer.from(c.publicKey), c.counter || 0, (c.transports || []).join(','), name, rpID]);
  await getPool().query(`INSERT INTO activity_log(time, actor, action, details) VALUES (now() AT TIME ZONE $1, $2, 'PASSKEY_ADD', $3)`,
    [process.env.TZ || 'Asia/Dhaka', me.id, name]).catch(() => {});
  res.json({ ok: true, name });
}));
router.get('/list', guard(async (req, res) => {
  const me = await adminOf(req); if (!me) return fail(res, 401, 'SESSION_EXPIRED');
  const { rows } = await getPool().query(`SELECT id, name, rp_id,
      to_char(created_at AT TIME ZONE $2, 'YYYY-MM-DD"T"HH24:MI:SS') AS created, to_char(last_used AT TIME ZONE $2, 'YYYY-MM-DD"T"HH24:MI:SS') AS used
    FROM admin_passkeys WHERE admin_id = $1 ORDER BY created_at DESC`, [me.id, process.env.TZ || 'Asia/Dhaka']);
  res.json({ ok: true, here: rpOf(req).rpID, items: rows });
}));
router.post('/delete', guard(async (req, res) => {
  const me = await adminOf(req); if (!me) return fail(res, 401, 'SESSION_EXPIRED');
  const r = await getPool().query('DELETE FROM admin_passkeys WHERE id = $1 AND admin_id = $2 RETURNING name', [String(req.body.id || ''), me.id]);
  if (r.rows.length) await getPool().query(`INSERT INTO activity_log(time, actor, action, details) VALUES (now() AT TIME ZONE $1, $2, 'PASSKEY_REMOVE', $3)`,
    [process.env.TZ || 'Asia/Dhaka', me.id, r.rows[0].name]).catch(() => {});
  res.json({ ok: true });
}));

/* ---------- sign in with fingerprint (login page) ---------- */
router.post('/login-options', guard(async (req, res) => {
  const { rpID } = rpOf(req);
  const { rows } = await getPool().query('SELECT count(*)::int AS n FROM admin_passkeys WHERE rp_id = $1', [rpID]);
  if (!rows[0].n) return res.json({ ok: true, none: true });   // nothing set up on this address: don't open the browser's passkey window
  const options = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
  const id = crypto.randomUUID();
  await cacheSet('PKL_' + id, options.challenge, 300);
  res.json({ ok: true, id, options });
}));
router.post('/login', guard(async (req, res) => {
  const expectedChallenge = await cacheTake('PKL_' + String(req.body.id || '').slice(0, 64));
  if (!expectedChallenge) return fail(res, 400, 'That took too long. Please try again.');
  const resp = req.body.response || {};
  const { rows } = await getPool().query('SELECT * FROM admin_passkeys WHERE id = $1', [String(resp.id || '')]);
  if (!rows.length) return fail(res, 400, 'This fingerprint is not set up for Orbix Admin on this device. Log in with your password, then add it in Settings.');
  const pk = rows[0];
  const { rpID, origin } = rpOf(req);
  const v = await verifyAuthenticationResponse({ response: resp, expectedChallenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
    credential: { id: pk.id, publicKey: new Uint8Array(pk.public_key), counter: Number(pk.counter), transports: pk.transports ? pk.transports.split(',') : undefined } });
  if (!v.verified) return fail(res, 400, 'Fingerprint sign-in failed. Please try again.');
  await getPool().query('UPDATE admin_passkeys SET counter = $2, last_used = now() WHERE id = $1', [pk.id, v.authenticationInfo.newCounter || 0]);
  const { result: r } = await withStore(s => {
    const result = call(s, 'passkeyLogin_', [pk.admin_id]);
    let dash; try { dash = call(s, 'adminDashboard', [result.token]); } catch (e) {}   // the panel's data, in the same trip
    return { result, dash };
  }, '');
  res.json({ ok: true, result: r.result, dash: r.dash });
}));

module.exports = { router, deviceName };
