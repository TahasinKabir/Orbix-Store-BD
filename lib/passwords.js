'use strict';
/**
 * Customer passwords: rules and hashing (scrypt with a random salt, 32 MB of memory per try). Used by lib/otp.js.
 * They are kept in their own table, customer_passwords, that is never part of the admin panel's data. Nobody can read a password back.
 */
const crypto = require('crypto');
const COST = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const COMMON = /^(.)\1+$|^(password|passw0rd|qwerty(ui(op)?)?|iloveyou|bangladesh|orbix|admin|welcome|abcd?)[\d!@#]*$|^0?1234567(8(90?)?)?$|^0?987654321?0?$|^(1234){2,}$|^(1122){2,}(33)?$/i;

const derive = (pw, salt) => new Promise((ok, no) => crypto.scrypt(String(pw).normalize('NFKC'), salt, 32, COST, (e, k) => e ? no(e) : ok(k)));
async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  return 's1$' + salt.toString('base64') + '$' + (await derive(pw, salt)).toString('base64');
}
const NOBODY = 's1$' + Buffer.alloc(16).toString('base64') + '$' + Buffer.alloc(32).toString('base64');
/** Without a stored password the same work is done for nothing, so the time it takes says nothing about the account */
async function checkPassword(pw, stored) {
  const [, salt, want] = (stored || NOBODY).split('$'), k = await derive(pw, Buffer.from(salt, 'base64')), w = Buffer.from(want, 'base64');
  return w.length === k.length && crypto.timingSafeEqual(w, k) && !!stored;
}
/** '' = fine, else what is wrong. `own` = this customer's phone, email, CID and name, which make poor passwords. */
function problem(pw, own = []) {
  const v = String(pw == null ? '' : pw), flat = v.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (v.length < 8) return 'Use at least 8 characters for your password.';
  if (v.length > 128) return 'Use at most 128 characters for your password.';
  if (COMMON.test(v)) return 'That password is too easy to guess. Please choose another.';
  if (own.some(o => { const x = String(o || '').toLowerCase(), f = x.replace(/[^\p{L}\p{N}]/gu, ''); return f.length > 3 && (flat === f || (/^\d{10,}$/.test(f) && flat.slice(-10) === f.slice(-10)) || v.toLowerCase() === x.split('@')[0]); }))
    return 'Don’t use your phone number, email, CID or name as the password.';
  return '';
}
module.exports = { hashPassword, checkPassword, problem };
