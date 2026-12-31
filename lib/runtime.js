'use strict';
/**
 * Runs the original Code.gs (unchanged business logic) inside Node.
 * The Google services it uses are replaced by small shims:
 *   Sheets → Postgres tables (via a per-request Store), Script Properties → app_settings,
 *   Cache → app_cache, MailApp/GmailApp → SMTP.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { TZ, formatDate, toDb, fromDb } = require('./values');
const { buildTables } = require('./schema');
const { sendSync } = require('./mailer');

const LEGACY = path.join(__dirname, '..', 'legacy');
const file = n => fs.readFileSync(path.join(LEGACY, n), 'utf8');

const signed = buf => Array.from(buf, b => (b > 127 ? b - 256 : b));
const toBuf = v => Buffer.isBuffer(v) ? v : Array.isArray(v) ? Buffer.from(v.map(b => b & 0xff)) : Buffer.from(String(v), 'utf8');

function makeBlob(data, mime, name) {
  const buf = toBuf(data);
  return { _buf: buf, getBytes: () => signed(buf), getContentType: () => mime || 'application/octet-stream',
    getName: () => name || 'file', getDataAsString: () => buf.toString('utf8'), setName(n) { name = n; return this; } };
}

let cur = null;   // the Store of the request that is running right now (runs are synchronous, so one at a time)
const S = () => { if (!cur) throw new Error('No data store for this call.'); return cur; };

const shims = {
  console,
  Logger: { log: (...a) => console.log('[Code.gs]', ...a) },
  PropertiesService: { getScriptProperties: () => ({
    getProperty: k => S().getProp(k), setProperty(k, v) { S().setProp(k, v); return this; },
    deleteProperty(k) { S().setProp(k, null); return this; }, getProperties: () => S().allProps(),
  }) },
  CacheService: { getScriptCache: () => ({
    get: k => S().cacheGet(k), put: (k, v, ttl) => S().cachePut(k, v, ttl), remove: k => S().cachePut(k, null),
  }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {}, hasLock: () => true }) },
  Utilities: {
    DigestAlgorithm: { SHA_256: 'sha256', SHA_1: 'sha1', MD5: 'md5', SHA_512: 'sha512' },
    Charset: { UTF_8: 'utf8' },
    computeDigest: (alg, v) => signed(crypto.createHash(alg).update(toBuf(v)).digest()),
    formatDate: (d, tz, p) => formatDate(d, tz, p),
    getUuid: () => crypto.randomUUID(),
    newBlob: (data, mime, name) => makeBlob(data === undefined ? '' : data, mime, name),
    base64Decode: s => signed(Buffer.from(String(s), 'base64')),
    base64Encode: v => toBuf(v).toString('base64'),
    sleep() {},
  },
  MailApp: {
    sendEmail(a, subject, body, opts) {
      const o = typeof a === 'object' ? a : Object.assign({ to: a, subject, body }, opts || {});
      sendSync(o); S().sent++;
    },
    getRemainingDailyQuota: () => 100,
  },
  GmailApp: {
    sendEmail: (to, subject, body, opts) => { sendSync(Object.assign({ to, subject, body }, opts || {})); S().sent++; },
    getAliases: () => String(process.env.SMTP_ALIASES || '').split(',').map(s => s.trim()).filter(Boolean),
  },
  Session: { getEffectiveUser: () => ({ getEmail: () => process.env.SMTP_USER || '' }), getScriptTimeZone: () => TZ },
  ScriptApp: {
    getService: () => ({ getUrl: () => (cur && cur.baseUrl) || process.env.PUBLIC_URL || '' }),
    getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => { const t = { timeBased: () => t, everyDays: () => t, atHour: () => t, onMonthDay: () => t, create: () => t }; return t; },
  },
  HtmlService: {
    createHtmlOutputFromFile: n => ({ getContent: () => file(n.endsWith('.html') ? n : n + '.html') }),
    XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
  },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType() { return s; } }) },
};

const ctx = vm.createContext(Object.assign({}, shims));
vm.runInContext(file('Code.gs'), ctx, { filename: 'Code.gs' });
const SHEETS = vm.runInContext('SHEETS', ctx);
const CONFIG = vm.runInContext('CONFIG', ctx);
const T = buildTables(SHEETS);
const tableOf = def => { const k = Object.keys(SHEETS).find(K => SHEETS[K] === def || SHEETS[K].name === def.name); return T[k]; };

/* ---- data layer of Code.gs, re-pointed at the Store ---- */
Object.assign(ctx, {
  tz_: () => TZ,
  readRows_: def => S().read(tableOf(def)),
  appendRow_: (def, obj) => S().append(tableOf(def), obj),
  updateRow_: (def, key, patch) => S().update(tableOf(def), key, patch),
  deleteWhere_: (def, test) => S().deleteWhere(tableOf(def), test),
  ensureHeaders_: () => {},
  // The log is not loaded into the Store: its lines for deleted customers are removed with SQL in Store.save
  purgeLogFor_: cids => { S().logPurge.push(...Array.from(cids, String)); },
  ensureSheet_: () => {},
  hasPassword_: cid => S().locked.has(String(cid)),
  customerSession_: () => S().session || {},   // what the visitor has proved with a login code or password (lib/otp.js)
  installTriggers: () => {},
  getSS_: () => { throw new Error('Google Sheets is not used on the website.'); },
  sheet_: () => { throw new Error('Google Sheets is not used on the website.'); },
  setup: () => {
    vm.runInContext('seedCatalog_()', ctx);
    if (!ctx.readRows_(SHEETS.ADMINS).length) ctx.createAdmin_(CONFIG.DEFAULT_ADMIN_ID, CONFIG.DEFAULT_ADMIN_PASSWORD);
  },
});

/** Functions the web pages and the desktop app may call (same list as doPost + the public portal). */
const ADMIN_FNS = ['adminUpdateRequestPrice', 'adminAnswerPrice', 'adminUpdateRequestItems', 'adminLogin', 'adminLogout', 'adminDashboard', 'adminSaveCustomer', 'adminCreateInvoice', 'adminRecordPayment',
  'adminUpdateInvoice', 'adminDeleteInvoice', 'adminEmailInvoice', 'adminSetSubStatus', 'adminUpdateSubDates', 'adminSendReminder', 'adminSendAllPending',
  'adminSendDigest', 'adminChangePassword', 'adminGetTeam', 'adminSaveProfile', 'adminSaveAdmin', 'adminRemoveAdmin',
  'adminSaveContact', 'adminAddExpense', 'adminDeleteExpense', 'adminSaveProduct', 'adminDeleteProduct', 'adminUpdateRequest',
  'adminDeleteRequest', 'adminSavePolicy', 'adminSendEmail', 'adminCreateRequest', 'adminRenewalDraft', 'adminGetQr',
  'adminSaveSettings', 'adminMonthlyReport', 'adminEmailMonthlyReport',
  'adminSaveReadyMail', 'adminAssignReadyMail', 'adminReleaseReadyMail', 'adminDeleteReadyMail', 'adminRenewReadyMail',
  'adminSetReviewStatus', 'adminDeleteReview', 'adminSaveCoupon', 'adminSetCouponStatus', 'adminDeleteCoupon', 'adminMarkReminderSent', 'adminSetReminderDeclined', 'adminSetReminderReply',
  'adminSetLiveFeed', 'adminSetOrderChannel', 'adminSeedDemo', 'adminClearDemo', 'adminDemoStatus'];
const PUBLIC_FNS = ['getConfig', 'getStoreConfig', 'getCatalog', 'registerCustomer', 'lookupCustomer', 'requestProduct', 'getReviews', 'reviewProducts', 'submitReview', 'setCustomerAvatar', 'lookupCompany', 'submitCompanyRequest', 'requestCompanyPrice', 'checkPromoCode'];
const ALLOWED = new Set([...ADMIN_FNS, ...PUBLIC_FNS, 'config']);

/** Run one Code.gs function synchronously against an already-loaded store. */
function call(store, fn, args) {
  cur = store;
  try {
    vm.runInContext('CFG_CACHE_ = null', ctx);            // settings are re-read from the database every call
    if (fn === 'config') fn = 'getConfig';
    const f = ctx[fn];
    if (typeof f !== 'function') throw new Error('Unknown action "' + fn + '".');
    return f.apply(null, Array.isArray(args) ? args : []);
  } finally { cur = null; }
}

module.exports = { ctx, SHEETS, CONFIG, T, call, ALLOWED, file, toDb, fromDb, makeBlob };
