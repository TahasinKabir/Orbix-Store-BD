'use strict';
process.env.TZ = process.env.APP_TIMEZONE || 'Asia/Dhaka';   // Code.gs uses local dates (new Date(y, m, d))
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { call, ALLOWED, file, CONFIG } = require('./lib/runtime');
const { ensureSchema, withStore, readStore, getPool } = require('./lib/db');
const { invoicePage, missingPage } = require('./lib/invoice-page');
const verify = require('./lib/verify-page');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

/** Request body as Buffer/string/object. Works on plain Node and on Vercel (which may have parsed it already). */
async function readBody(req, limit) {
  if (req.body !== undefined) return req.body;
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw new Error('Upload is too large.'); chunks.push(c); }
  return Buffer.concat(chunks);
}

async function jsonBody(req, limit) {
  let body = await readBody(req, limit);
  if (Buffer.isBuffer(body)) body = body.toString('utf8');
  if (typeof body === 'string') body = JSON.parse(body || '{}');
  return body || {};
}

const vault = require('./lib/vault');
const baseUrl = req => process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

/* ------------------------------ pages ------------------------------ */
/* Speed: what is the same for every visitor is kept by Vercel's CDN, close to the visitor (s-maxage), instead of crossing the
   world to the function each time. A new deployment starts with an empty CDN cache, so nothing here can outlive its version. */
const FOREVER = 'public, max-age=31536000, s-maxage=31536000, immutable';
const zlib = require('zlib');
const packed = body => ({ body, br: zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } }), gz: zlib.gzipSync(body, { level: 9 }) });
function sendPacked(req, res, b) {
  const enc = req.get('accept-encoding') || '';
  res.set('Vary', 'Accept-Encoding');
  if (/\bbr\b/.test(enc)) res.set('Content-Encoding', 'br').send(b.br);
  else if (/\bgzip\b/.test(enc)) res.set('Content-Encoding', 'gzip').send(b.gz);
  else res.send(b.body);
}
/* The store page's React + Glisse bundle (built from store/, committed to legacy/store/). Cached for a year; the ?v= hash changes with it. */
const STORE_JS = path.join(__dirname, 'legacy', 'store', 'store.js');
let storeJs = null;
function storeBundle() {
  if (!storeJs) { const body = fs.readFileSync(STORE_JS); storeJs = { body, v: crypto.createHash('md5').update(body).digest('hex').slice(0, 10) }; }
  return storeJs;
}
app.get('/assets/store.js', (req, res) => {
  try {
    const b = storeBundle();
    if (!b.br) Object.assign(b, packed(b.body));
    res.set('Cache-Control', req.query.v === b.v ? FOREVER : 'no-cache').type('application/javascript');
    sendPacked(req, res, b);
  } catch (e) { console.error('[store.js] ' + e.message); res.status(404).type('text').send('// not built'); }
});

app.get('/assets/avatars/:file', (req, res) => {
  const f = String(req.params.file);
  if (!/^(r[mf]\d\d\.svg|CREDITS\.txt)$/.test(f)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=604800, s-maxage=31536000').sendFile(path.join(__dirname, 'legacy', 'avatars', f), e => { if (e && !res.headersSent) res.status(404).end(); });
});
// Brand logos too detailed to repeat inside the page (see BRAND_ICONS in Shared.html and `cover` in product-brands.js)
app.get('/assets/brands/:file', (req, res) => {
  if (!/^[a-z0-9-]+\.svg$/.test(req.params.file)) return res.status(404).end();
  res.set('Cache-Control', 'public, max-age=86400, s-maxage=31536000').sendFile(path.join(__dirname, 'legacy', 'store', 'brands', req.params.file), e => { if (e && !res.headersSent) res.status(404).end(); });
});
// PDF viewer of the invoice (pdf.js 6.5.438, Apache-2.0, unchanged files from pdfjs-dist/legacy/build). The version is in the address, so it is kept for good.
app.get('/assets/pdfjs-6.5.438/:file', (req, res) => {
  if (!/^pdf(\.worker)?\.min\.mjs$/.test(req.params.file)) return res.status(404).end();
  res.set('Cache-Control', FOREVER).type('text/javascript').sendFile(path.join(__dirname, 'legacy', 'store', 'pdfjs', req.params.file), e => { if (e && !res.headersSent) res.status(404).end(); });
});
app.get('/assets/founder.jpg', (req, res) => res.set('Cache-Control', 'public, max-age=86400').sendFile(path.join(__dirname, 'legacy', 'store', 'founder.jpg')));

/* The big <style> and <script> blocks of the pages are sent as files of their own (/assets/p/<name>.<hash>.css|js), so a browser
   downloads them once and a reload brings only a few KB. Edit the .html files as before: this split happens here, by itself. */
const PARTS = {}, TEMPLATES = {};
function template(page) {
  if (TEMPLATES[page]) return TEMPLATES[page];
  let n = 0; const scripts = [];
  let html = file(page + '.html')
    .replace(/<\?!=\s*STORE_V\s*\?>/g, () => { try { return storeBundle().v; } catch (e) { return '0'; } })
    .replace(/<\?!=\s*include\('(\w+)'\)\s*\?>/g, (_, f) => file(f + '.html'))
    .replace(/<(style|script)>([\s\S]*?)<\/\1>/g, (all, tag, body) => {
      if (body.length < 4000 || body.includes('<?!=')) return all;
      const buf = Buffer.from(body), name = page.toLowerCase() + (++n), ext = tag === 'style' ? 'css' : 'js';
      const v = crypto.createHash('md5').update(buf).digest('hex').slice(0, 10), url = `/assets/p/${name}.${v}.${ext}`;
      PARTS[name + '.' + ext] = { v, body: buf };
      if (ext === 'css') return `<link rel="stylesheet" href="${url}">`;
      scripts.push(url); return `<script src="${url}"></script>`;
    })
    // Web fonts must not hold back the first paint; the system font shows until they arrive
    .replace(/<link href="(https:\/\/fonts\.googleapis\.com[^"]+)" rel="stylesheet">/g, '<link href="$1" rel="stylesheet" media="print" onload="this.media=\'all\'">');
  const store = html.match(/\/assets\/store\.js\?v=\w+/); if (store) scripts.push(store[0]);
  html = html.replace('<head>', () => `<head>\n  <title>${page === 'Admin' ? CONFIG.BRAND + ' — Admin' : CONFIG.BRAND + ' · Official AI & OTT Subscriptions'}</title>\n  <meta name="description" content="Genuine ChatGPT, Claude, Gemini, Netflix, YouTube Premium and more in Bangladesh. BDT prices, EBL & bKash payments, fast activation.">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <meta name="mobile-web-app-capable" content="yes">${scripts.map(u => `\n  <link rel="preload" as="script" href="${u}">`).join('')}`);
  return (TEMPLATES[page] = html);
}
app.get('/assets/p/:file', (req, res) => {
  try {
    const m = String(req.params.file).match(/^([a-z]+\d+)\.(\w+)\.(css|js)$/);
    if (m) { template('Index'); template('Admin'); }
    const p = m && PARTS[m[1] + '.' + m[3]];
    if (!p) return res.status(404).set('Cache-Control', 'no-store').end();
    if (!p.br) Object.assign(p, packed(p.body));
    // Another hash = a page opened just before an update: it gets today's file, but nobody keeps it under that name
    res.set('Cache-Control', p.v === m[2] ? FOREVER : 'no-store').type(m[3] === 'css' ? 'text/css' : 'application/javascript');
    sendPacked(req, res, p);
  } catch (e) { console.error('[part] ' + e.message); res.status(500).set('Cache-Control', 'no-store').end(); }
});
const inPage = v => JSON.stringify(v === undefined ? null : v).replace(/</g, '\\u003c');
const render = (page, config, boot) => template(page)
  .replace(/<\?!=\s*JSON\.stringify\(config\)\s*\?>/g, () => inPage(config))
  .replace(/<\?!=\s*JSON\.stringify\(boot\)\s*\?>/g, () => inPage(boot));

async function adminPage(req, res) {
  try {
    await ensureSchema();
    const { result } = await readStore(s => call(s, 'getConfig', []), baseUrl(req));
    res.set('Cache-Control', 'no-store').type('html').send(render('Admin', result));
  } catch (e) { startFailed(res, e); }
}
/* The store page is the same for everyone (who is signed in is known only to the browser), so the CDN keeps it: a visitor gets it
   at once while a fresh copy is made in the background. Products, reviews and Live Orders are inside the page. `v` holds their
   fingerprints as they were just BEFORE the data was read; the page compares them with /api/live as soon as it opens and fetches
   whatever has changed since. Never put anything about one visitor in here. */
async function storePage(req, res) {
  try {
    await ensureSchema();
    const v = await liveHashes('');
    const [{ result }, sales] = await Promise.all([
      readStore(s => ({ config: call(s, 'getStoreConfig', []), catalog: call(s, 'getCatalog', []), reviews: call(s, 'getReviews', []) }), baseUrl(req)),
      liveSales().catch(() => null)]);
    const boot = { catalog: result.catalog, reviews: result.reviews, sales, v: { products: v.products, reviews: v.reviews, sales: sales ? v.sales : '', config: v.config } };
    res.set('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=86400').type('html').send(render('Index', result.config, boot));
  } catch (e) { startFailed(res, e); }
}
function startFailed(res, e) { console.error(e); res.status(500).set('Cache-Control', 'no-store').type('text').send('Orbix could not start: ' + e.message); }
app.get('/', (req, res, next) => req.query.page === 'admin' ? toAdminHost(req, res, next) : next(), (req, res) => req.query.page === 'admin' ? adminPage(req, res) : storePage(req, res));
/* Passkeys (fingerprint sign-in) belong to one web address, so the admin panel always opens on the main one.
   The other Orbix addresses send /admin there; preview deployments are left alone. */
const ADMIN_HOST = (process.env.ADMIN_HOST || 'orbixbd.vercel.app').toLowerCase();
const ADMIN_ALIASES = new Set(['orbixstorebd.vercel.app', 'orbix-store-bd.vercel.app', 'orbix-store-bd-orbix14.vercel.app']);
const toAdminHost = (req, res, next) => {
  const host = String(req.get('host') || '').split(':')[0].toLowerCase();
  if (ADMIN_ALIASES.has(host) && host !== ADMIN_HOST) return res.redirect(302, 'https://' + ADMIN_HOST + req.originalUrl);
  next();
};
app.get('/admin', toAdminHost, adminPage);
/* Store direct links (shareable): /signup (also /new-user, /register) opens New User sign-up, /company the company order page, /company/new company sign-up, /login the Log in window,
   /my-orders the customer's orders, /products/<slug> a product's own page (store/src/products-config.js),
   /set-password#<one-time key> the window to choose a password (link sent by an admin),
   /issues the Issue Tracker and /issues/ISS-001#<private key> one conversation (the key after # never reaches the server). Same page as /; the store reads the path. */
app.get('/invoice/:id', async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  try {
    await ensureSchema();
    const id = String(req.params.id);
    // Cheap lock-free check first, so wrong or deleted links never load the whole store
    const hit = /^[a-f0-9]{32}$/.test(id) && (await getPool().query('SELECT 1 FROM renewal_invoices WHERE renewal_id = $1', [id])).rows.length;
    const inv = hit ? (await withStore(s => call(s, 'renewalInvoicePage_', [id]), baseUrl(req))).result : null;
    res.status(inv ? 200 : 404).type('html').send(inv ? invoicePage(inv) : missingPage(CONFIG));
  } catch (e) { console.error('[invoice] ' + e.message); res.status(500).type('text').send('This invoice could not be opened. Please try again in a minute.'); }
});
/* Open PDF on a company invoice's QR page: shows the bill on screen, then asks whether to download it. The page itself holds no data: it loads /pdf below. */
app.get('/verify/:id/:code/view', (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' }).type('html');
  const id = String(req.params.id).trim().toUpperCase(), code = String(req.params.code).toLowerCase();
  if (!/^[A-Z0-9][A-Z0-9-]{2,39}$/.test(id) || !/^[a-f0-9]{24}$/.test(code)) return res.status(404).send(verify.notFoundPage(id.slice(0, 60), CONFIG));
  res.send(verify.viewPage(id, code));
});
/* The invoice as a PDF: shown in the browser, or saved as a file with ?download=1. Needs the same secret code as the full details. */
app.get('/verify/:id/:code/pdf', async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' });
  const id = String(req.params.id).trim().toUpperCase().slice(0, 60), code = String(req.params.code).toLowerCase();
  try {
    await ensureSchema();
    try { await limitVisitor(req, 'VFY_', 40); } catch (e) { if (!/^Too many/.test(e.message)) throw e; return res.status(429).type('html').send(verify.busyPage(CONFIG)); }
    const v = await verify.find(getPool(), id, publicName, code);
    if (!v || !v.full) return res.status(404).type('html').send(verify.notFoundPage(id, CONFIG));
    const pdf = require('./lib/invoice-pdf'), inv = await pdf.load(getPool(), v.invoiceId);
    const out = await pdf.draw(inv, CONFIG.SITE_URL.replace(/\/+$/, '') + '/verify/' + encodeURIComponent(v.invoiceId) + '/' + code, CONFIG);
    res.set('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="Orbix-${v.invoiceId.replace(/[^\w-]/g, '')}.pdf"`).type('application/pdf').send(out);
  } catch (e) { console.error('[verify pdf] ' + e.message); res.status(500).type('text').send('The PDF could not be made. Please try again in a minute.'); }
});
/* Public check of a purchase: the QR code on every invoice opens /verify/<invoice number> (an order ID works too). Read-only, no login.
   Numbers run in order and can be guessed, so each visitor gets a limited number of checks, and lib/verify-page.js reads only
   what the page shows: never a full CID, phone, address, transaction ID, cost or profit. A company invoice's QR also has a secret code
   (/verify/<invoice>/<code>); only that link shows the representative's name, designation and the account emails. */
app.get(['/verify', '/verify/:id', '/verify/:id/:code'], async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' }).type('html');
  const id = String(req.params.id || req.query.id || '').trim().toUpperCase().slice(0, 60);
  try {
    if (!id) return res.send(verify.askPage(CONFIG));
    await ensureSchema();
    try { await limitVisitor(req, 'VFY_', 40); } catch (e) { if (!/^Too many/.test(e.message)) throw e; return res.status(429).send(verify.busyPage(CONFIG)); }
    const inv = await verify.find(getPool(), id, publicName, String(req.params.code || '').toLowerCase());
    res.status(inv ? 200 : 404).send(inv ? verify.verifyPage(inv, CONFIG) : verify.notFoundPage(id, CONFIG));
  } catch (e) { console.error('[verify] ' + e.message); res.status(500).type('text').send('This invoice could not be checked. Please try again in a minute.'); }
});
app.get(['/signup', '/new-user', '/register', '/company', '/company/new', '/login', '/my-orders', '/issues', '/issues/:id', '/products', '/products/:slug', '/set-password'], storePage);

/* ------------------------------- API -------------------------------
 * Same format as the Apps Script doPost, so the desktop app works too:
 * POST /api  {"fn":"adminLogin","args":["admin","password"]}  →  {"ok":true,"result":...}
 */
app.use('/api', (req, res, next) => {
  res.set({ 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Token' });
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});
/* Review checks tell what a CID, phone or email has bought, so each visitor gets LIMIT_MAX of them per LIMIT_SEC.
 * Counted here and not in Code.gs, because a failed call there saves nothing. Addresses are stored hashed. */
const LIMITED = new Set(['reviewProducts', 'submitReview']), LIMIT_MAX = 15, LIMIT_SEC = 600;
/* Same limit, counted apart, for coupons and Refer IDs: they could be guessed through the Apply button or by placing orders. */
const triesCode = (fn, args) => fn === 'checkPromoCode' || (fn === 'requestProduct' && !!(args && args[0] && (args[0].promoCode || args[0].referralCode)));
async function limitVisitor(req, prefix, max = LIMIT_MAX, sec = LIMIT_SEC) {
  const key = prefix + crypto.createHash('sha256').update('orbix|' + (req.ip || '')).digest('hex').slice(0, 32);
  const { rows } = await getPool().query(`INSERT INTO app_cache AS a (key, value, expires_at) VALUES ($1, '1', now() + make_interval(secs => $2))
    ON CONFLICT (key) DO UPDATE SET value = CASE WHEN a.expires_at > now() THEN (a.value::int + 1)::text ELSE '1' END,
      expires_at = CASE WHEN a.expires_at > now() THEN a.expires_at ELSE EXCLUDED.expires_at END RETURNING value::int AS n`, [key, sec]);
  if (rows[0].n > max) throw new Error('Too many tries. Please wait ' + (sec > 3600 ? 'until tomorrow' : '10 minutes') + ' and try again.');
}
/* Store functions that only read: they run without the global lock (readStore in lib/db.js), so My Orders loads
 * without queueing behind the catalog, the reviews or an admin save. */
const READ_ONLY = new Set(['getConfig', 'getStoreConfig', 'getCatalog', 'getReviews', 'lookupCustomer', 'checkPromoCode',
  'adminDashboard', 'adminGetTeam', 'adminMonthlyReport', 'adminRenewalDraft', 'adminDemoStatus']);
/* An admin save can ask for the panel's fresh data in the same answer (body.dash), made from the same copy of the data the save
 * just changed. Without it every save needed a second trip. If that part fails, the save still stands and the panel asks again. */
function withDash(s, fn, args) {
  const result = call(s, fn, args);
  let dash; try { dash = call(s, 'adminDashboard', [fn === 'adminLogin' ? result.token : args[0]]); } catch (e) { console.error('[dash] ' + e.message); }
  return { result, dash };
}
app.post(['/api', '/exec'], async (req, res) => {
  let out;
  try {
    const body = await jsonBody(req, 5e6);
    const fn = String(body.fn || '');
    if (!ALLOWED.has(fn)) throw new Error('Unknown action "' + fn + '".');
    await ensureSchema();
    const secrets = vault.take(fn, body.args);   // account passwords leave the request here: Code.gs never sees them
    const keep = (s, r) => { if (secrets && r && r.orderId) s.vault = { orderId: r.orderId, list: secrets }; return r; };
    if (LIMITED.has(fn)) await limitVisitor(req, 'RVL_');
    if (triesCode(fn, body.args)) await limitVisitor(req, 'RFL_');
    if (fn === 'lookupCompany') await limitVisitor(req, 'CLV_', 30);   // finds by email too: no long guessing
    if (fn === 'requestCompanyPrice') await limitVisitor(req, 'CPR_', 20);
    if (fn === 'registerCustomer' && body.args && body.args[0] && body.args[0].type === 'Company') await limitVisitor(req, 'RCO_', 20);   // sign-up says if a phone or email is in use, so no long guessing
    if (fn === 'adminLogout') {   // ends the session directly: no waiting for the lock and no loading of the data
      await getPool().query('DELETE FROM app_cache WHERE key = $1', ['S_' + String(body.args && body.args[0] || '').slice(0, 200)]);
      out = { ok: true, result: true };
    } else if (body.dash === true && fn.startsWith('admin') && !READ_ONLY.has(fn) && Array.isArray(body.args)) {
      const { result } = await withStore(s => { const r = withDash(s, fn, body.args); keep(s, r.result); return r; }, baseUrl(req));
      out = { ok: true, result: result.result, dash: result.dash };
    } else {
      const session = fn.startsWith('admin') ? null : await otp.session(req);   // what this visitor has proved with a login code or password
      let first = '';   // the password chosen at sign-up, hashed: it is saved in the same step as the new account
      if (fn === 'registerCustomer') first = await otp.signupPassword(body.args && body.args[0]);
      const { result } = await (READ_ONLY.has(fn) ? readStore : withStore)(s => { s.session = session; const r = keep(s, call(s, fn, body.args)); if (first && r && r.cid && !r.existing) s.newPassword = { cid: r.cid, hash: first }; return r; }, baseUrl(req));
      if (first && result.cid && !result.existing) await otp.afterSignup(req, res, result.cid);
      out = { ok: true, result };
    }
  } catch (e) {
    if (!(e && e.message === 'SESSION_EXPIRED')) console.error('[' + (req.body && req.body.fn || 'api') + '] ' + (e && e.message));
    out = { ok: false, error: e && e.message ? e.message : String(e) };
  }
  res.set('Cache-Control', 'no-store').json(out);
});

/* Customer login codes and passwords: /api/otp for the store, /api/admin-otp for the panel (lib/otp.js) */
const otp = require('./lib/otp')({ jsonBody, adminSession, limitVisitor });
app.use('/api/otp', otp.pub);
app.use('/api/admin-otp', otp.adm);
/** True when this account is protected and the visitor hasn't logged in to it. For routes that don't go through Code.gs (guardCustomer_ there). */
async function lockedFor(req, cid) {
  const { mode, numbers } = await otp.settings();
  const { rows } = await getPool().query('SELECT cid, whatsapp, email, EXISTS (SELECT 1 FROM customer_passwords p WHERE p.cid = c.cid) AS locked FROM customers c WHERE cid = $1', [cid]);
  if (mode !== 'all' && !(rows.length && (rows[0].locked || (mode === 'demo' && numbers.includes(otp.phoneOf(rows[0].whatsapp)))))) return false;
  return !rows.length || !otp.opens(await otp.session(req), rows[0]);
}

/* Account passwords of company orders: read, set or remove one at a time, admins only (lib/vault.js) */
app.use('/api/admin-accounts', vault.router({ jsonBody, adminSession }));

/* Fingerprint / Face ID sign-in for admins (passkeys) */
app.use('/api/passkey', (req, res, next) => require('./lib/passkeys').router(req, res, next));   // its library loads on first use, not on every start

/* ------------------------ live refresh check ------------------------
 * GET /api/live?cid=CID-2601D  →  {"ok":true,"products":"<hash>","account":"<hash>|null"}
 * The store page polls this every second. It is one small read-only query (no lock, no full data load),
 * and the page only calls getCatalog / lookupCustomer again when a hash changes.
 */
const LIVE_SQL = `SELECT
  (SELECT md5(coalesce(string_agg(t::text, '|' ORDER BY t.product_id), '')) FROM products t) AS products,
  (SELECT md5(coalesce(string_agg(t::text, '|' ORDER BY t.review_id), '')) FROM reviews t WHERE t.status = 'Approved') AS reviews,
  (SELECT md5(coalesce(string_agg(t.request_id || t.live_published_at || t.channel || t.product || t.plan || t.name, '|' ORDER BY t.request_id), ''))
     FROM requests t WHERE t.live_feed_approved = 'true') AS sales,
  (SELECT md5(coalesce(string_agg(t.key || '=' || t.value, '|' ORDER BY t.key), '')) FROM app_settings t WHERE t.key IN ('SETTINGS', 'POLICY', 'BUSINESS_WHATSAPP')) AS config,
  CASE WHEN $1 = '' THEN NULL ELSE md5(concat_ws('#',
    (SELECT string_agg(t::text, '|' ORDER BY t.cid) FROM customers t WHERE t.cid = $1),
    (SELECT string_agg(t::text, '|' ORDER BY t.invoice_id) FROM invoices t WHERE t.cid = $1),
    (SELECT string_agg(t::text, '|' ORDER BY t.payment_id) FROM payments t WHERE t.cid = $1),
    (SELECT string_agg(t::text, '|' ORDER BY t.sub_id) FROM subscriptions t WHERE t.cid = $1),
    (SELECT string_agg(t::text, '|' ORDER BY t.request_id) FROM requests t WHERE t.cid = $1),
    (SELECT string_agg(t.request_id || t.status || t.invoice_id, '|' ORDER BY t.request_id) FROM requests t WHERE t.promo_type = 'code' AND t.promo_cid = $1),
    (SELECT string_agg(t.invoice_id || t.status, '|' ORDER BY t.invoice_id) FROM invoices t WHERE t.promo_type = 'code' AND t.promo_cid = $1),
    (SELECT string_agg(t::text, '|' ORDER BY t.coupon_id) FROM coupons t WHERE position('"' || $1 || '"' IN t.cids_json) > 0),
    $2::text)) END AS account,
  $1 <> '' AND (EXISTS (SELECT 1 FROM app_settings t WHERE t.key = 'OTP') OR EXISTS (SELECT 1 FROM customer_passwords t WHERE t.cid = $1)) AS guarded`;
async function liveHashes(cid) {
  const d = new Date(), today = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();   // TZ = Asia/Dhaka
  return (await getPool().query(LIVE_SQL, [cid, today])).rows[0];
}
app.get('/api/live', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await ensureSchema();
    const cid = String(req.query.cid || '').trim().toUpperCase().slice(0, 40);
    await maybePurge();
    const h = await liveHashes(cid);
    if (h.account && h.guarded && await lockedFor(req, cid)) h.account = null;
    let build = ''; try { build = storeBundle().v; } catch (e) {}   // open pages reload themselves when this changes
    res.json({ ok: true, products: h.products, reviews: h.reviews, sales: h.sales, config: h.config, account: h.account, build });
  } catch (e) { console.error('[live] ' + e.message); res.status(500).json({ ok: false, error: 'unavailable' }); }
});

/* ------------------------- public Live Sales feed (store #live) -------------------------
 * GET /api/live-sales  →  {"ok":true,"orders":N,"customers":N,"items":[{id,customerName,product,plan,channel,publishedAt}]}
 * customerName is First name + last initial ("Shakil M."), made here so full names never reach the public page.
 * Only orders an admin approved (live_feed_approved = 'true'). The SELECT names every column it sends, so CID, email, phone,
 * address and prices can never leak; id is a one-way hash, not the request or order number. One lock-free read, like /api/live.
 * The store fetches it on load and again only when /api/live's "sales" fingerprint changes.
 */
const SALES_SQL = `SELECT md5('orbix-live:' || r.request_id) AS id,
    coalesce(nullif(c.name, ''), r.name) AS name, (c.type = 'Company' OR r.account_type = 'Company') AS company,
    r.product, r.plan, r.channel, r.live_published_at, r.note, r.months, r.is_demo
  FROM requests r LEFT JOIN customers c ON c.cid = r.cid AND r.cid <> ''
  WHERE r.live_feed_approved = 'true' AND r.account_type <> 'Vendor'
  ORDER BY r.live_published_at DESC, r.request_id DESC LIMIT 200`;
const CHANNELS = ['Website', 'WhatsApp', 'Facebook'];
/* Privacy: the public feed never gets a full name. "Shakil Mahmud" → "Shakil M.", "Md. Shakil Mahmud" → "Shakil M." (leading
   Md / Mohammad / Mst… titles are skipped), one word stays as it is ("Rafi"). A company keeps its business name. */
const NAME_TITLES = /^(md\.?|mohd\.?|mohammad|mohammed|muhammad|mohammod|mst\.?|mosammat|mrs?\.?|ms\.?|dr\.?|engr\.?|sk\.?|sheikh)$/i;
const capWord = w => w ? w.charAt(0).toLocaleUpperCase() + (w === w.toUpperCase() && w.length > 2 ? w.slice(1).toLowerCase() : w.slice(1)) : '';
function publicName(name, company) {
  const full = String(name || '').replace(/\s+/g, ' ').trim();
  if (!full) return 'Orbix customer';
  if (company) return full.slice(0, 60);
  let w = full.split(' ').filter(x => /[\p{L}]/u.test(x));
  while (w.length > 1 && NAME_TITLES.test(w[0])) w = w.slice(1);
  if (!w.length) return 'Orbix customer';
  const first = capWord(w[0]).slice(0, 30);
  if (w.length === 1) return first;
  const last = w[w.length - 1].replace(/^[^\p{L}]+/u, '');
  return last ? first + ' ' + last.charAt(0).toLocaleUpperCase() + '.' : first;
}
/* Click-to-open details on the store show only what the row already shows plus the plan length. Nothing else about the order
   (no CID, order / invoice number, amount, contact, address, company account or note) is ever sent. */
function durationText(months, plan) {
  let m = Number(months);
  if (!(m > 0)) { const x = /(\d+)\s*months?\b/i.exec(String(plan || '')); m = x ? Number(x[1]) : 0; }
  if (!(m > 0) || m > 60) return '';
  m = Math.round(m * 10) / 10;
  return m === 12 ? '1 year' : m + (m === 1 ? ' month' : ' months');
}
async function liveSales() {
    const { rows } = await getPool().query(SALES_SQL);
    const all = await getPool().query(`SELECT count(*)::int AS orders, count(DISTINCT coalesce(nullif(cid, ''), name))::int AS customers
      FROM requests WHERE live_feed_approved = 'true' AND account_type <> 'Vendor'`);
    const items = rows.map(r => ({
      id: String(r.id).slice(0, 16),
      customerName: publicName(r.name, r.company),   // never the full name
      product: String(r.product || ''),
      plan: String(r.plan || ''),
      channel: CHANNELS.includes(r.channel) ? r.channel : /Created by /.test(r.note || '') ? 'WhatsApp' : 'Website',
      publishedAt: String(r.live_published_at || ''),
      duration: durationText(r.months, r.plan),       // "1 month" / "3 months", '' when unknown
      ...(String(r.is_demo) === 'true' ? { sample: true } : {}),   // demo rows: the store labels them as samples, never as real orders
    }));
    return { ok: true, orders: all.rows[0].orders, customers: all.rows[0].customers, items };
}
app.get('/api/live-sales', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    await ensureSchema();
    res.json(await liveSales());
  } catch (e) { console.error('[live-sales] ' + e.message); res.status(500).json({ ok: false, error: 'unavailable' }); }
});

/* ------------------------- admin notifications -------------------------
 * GET /api/admin-live           →  {"ok":true,"v":<newest log id>,"issues":<newest Issue Tracker revision>,"issueCount":<issues left>,"code":<newest login code waiting>}   polled by the admin panel every few seconds
 * GET /api/admin-notifications  →  {"ok":true,"items":[{id,time,actor,action,details}]}   newest 60 plus the newest 100 chat messages, fetched only when v changes
 * Both need header "X-Admin-Token: <session token>". They are small lock-free queries (no full data load, unlike /api).
 */
const NOTIFY_SKIP = ['LOGIN', 'REGISTER', 'CHANGE_PASSWORD', 'UPDATE_PROFILE', 'EMAIL_FAIL', 'LIVE_APPROVE', 'LIVE_HIDE', 'ORDER_SOURCE', 'RENEWAL_INVOICE', 'RENEWAL_AUTO_DELETE', 'PASSWORD_LINK', 'ACCOUNT_PASSWORD_VIEW', 'ACCOUNT_PASSWORD_SET', 'ACCOUNT_PASSWORD_REMOVE'];   // REGISTER is covered by its NEW_ORDER line; EMAIL_FAIL hidden at the user's request (still in the activity log)
async function adminSession(req, res) {
  const token = String(req.get('x-admin-token') || '').trim().slice(0, 200);
  res.set('Cache-Control', 'no-store');
  if (!token) { res.status(401).json({ ok: false, error: 'SESSION_EXPIRED' }); return false; }
  await ensureSchema();
  const { rows } = await getPool().query('SELECT value FROM app_cache WHERE key = $1 AND expires_at > now()', ['S_' + token]);
  if (!rows.length) { res.status(401).json({ ok: false, error: 'SESSION_EXPIRED' }); return false; }
  return rows[0].value || 'admin';   // who is signed in
}
app.get('/api/admin-live', async (req, res) => {
  try {
    if (!(await adminSession(req, res))) return;
    await maybePurge();
    const { rows } = await getPool().query('SELECT (SELECT coalesce(max(id), 0) FROM activity_log)::text AS v, (SELECT coalesce(max(rev), 0) FROM issues)::int AS issues, (SELECT count(*) FROM issues)::int AS n, (SELECT coalesce(max(id), 0) FROM login_codes WHERE sealed <> \'\' AND expires_at > now())::int AS code');
    res.json({ ok: true, code: rows[0].code, v: rows[0].v, issues: rows[0].issues, issueCount: rows[0].n });
  } catch (e) { console.error('[admin-live] ' + e.message); res.status(500).json({ ok: false, error: 'unavailable' }); }
});
app.get('/api/admin-notifications', async (req, res) => {
  try {
    if (!(await adminSession(req, res))) return;
    const COLS = `id::int AS id, to_char(time, 'YYYY-MM-DD"T"HH24:MI:SS') AS time, actor, action, details`;
    // Apart, so a busy chat can't push orders out of the list
    const { rows } = await getPool().query(`(SELECT ${COLS} FROM activity_log WHERE NOT (action = ANY($1)) ORDER BY activity_log.id DESC LIMIT 60)
      UNION ALL (SELECT ${COLS} FROM activity_log WHERE action = 'ISSUE_REPLY' ORDER BY activity_log.id DESC LIMIT 100) ORDER BY id DESC`, [NOTIFY_SKIP.concat('ISSUE_REPLY')]);
    res.json({ ok: true, items: rows });
  } catch (e) { console.error('[admin-notifications] ' + e.message); res.status(500).json({ ok: false, error: 'unavailable' }); }
});

/* Issue Tracker: store page /issues and the admin panel's Issues tab (lib/issues.js) */
const issues = require('./lib/issues')({ jsonBody, adminSession, limitVisitor, lockedFor });
// A personal chat starts from a CID alone, and its answer holds the customer's number
app.post('/api/issues/chat', async (req, res, next) => {
  try {
    await ensureSchema();
    req.body = await jsonBody(req, 4.3e6);
    if (!(await lockedFor(req, String(req.body.cid || '').slice(0, 40)))) return next();
    res.set('Cache-Control', 'no-store').status(401).json({ ok: false, error: 'Log in first. This account is protected.' });
  } catch (e) { console.error('[issues] ' + e.message); res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' }); }
});
app.use('/api/issues', issues.pub);
app.use('/api/admin-issues', issues.adm);

/* --------------------------- daily job ---------------------------
 * Runs reminders, inactive customers and the monthly P&L email (Code.gs dailyJob).
 * Vercel Cron calls it with "Authorization: Bearer <CRON_SECRET>".
 */
/* ------------------- hourly auto-delete of zero-order accounts -------------------
 * Code.gs purgeUnconvertedCustomers_ deletes accounts older than 72 hours with no order, request,
 * invoice, subscription, payment, review or Ready Mail. It runs:
 *   - GET /api/cron/purge (CRON_SECRET), for an hourly scheduler
 *   - at most once an hour on live traffic (store /api/live and admin /api/admin-live polls):
 *     the first poll after the hour claims PURGE_TICK in app_cache atomically, so only one request runs it
 *   - in dailyJob and on every admin panel load/refresh (adminDashboard)
 * The same run deletes issues that were resolved 7 days ago (lib/issues.js) and renewal invoices left unpaid for 72 hours (purgeRenewalInvoices_).
 */
async function runPurge() {
  await issues.tidy();   // Issue Tracker: resolved for 7 days
  await otp.tidy();
  const { result } = await withStore(s => { call(s, 'purgeRenewalInvoices_', []); return call(s, 'purgeUnconvertedCustomers_', []); }, '');
  return result || 0;
}
async function maybePurge() {
  try {
    const { rows } = await getPool().query(`INSERT INTO app_cache(key, value, expires_at) VALUES ('PURGE_TICK', '', now() + interval '1 hour')
      ON CONFLICT (key) DO UPDATE SET expires_at = EXCLUDED.expires_at WHERE app_cache.expires_at <= now() RETURNING 1`);
    if (rows.length) await runPurge();
  } catch (e) { console.error('[purge] ' + e.message); }
}
app.all('/api/cron/purge', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const given = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '') || String(req.query.key || '');
  if (!secret || !safeEq(given, secret)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
  try { await ensureSchema(); res.json({ ok: true, deleted: await runPurge() }); }
  catch (e) { console.error(e); res.status(500).json({ ok: false, error: e.message }); }
});

app.all('/api/cron/daily', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  const given = String(req.get('authorization') || '').replace(/^Bearer\s+/i, '') || String(req.query.key || '');
  if (!secret || !safeEq(given, secret)) return res.status(401).json({ ok: false, error: 'Unauthorized' });
  try {
    await ensureSchema();
    await issues.tidy();
    const { store } = await withStore(s => call(s, 'dailyJob', []), baseUrl(req));
    res.json({ ok: true, emailsSent: store.sent });
  } catch (e) { console.error(e); res.status(500).json({ ok: false, error: e.message }); }
});

/* ------------------- one-time import from Google Sheets ------------------- */
function safeEq(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
app.get('/setup', (req, res) => {
  const on = !!process.env.SETUP_KEY;
  res.type('html').send(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Orbix — Import from Google Sheets</title>
<style>body{font:15px system-ui,sans-serif;background:#0b0f19;color:#e5e7eb;max-width:640px;margin:40px auto;padding:0 16px}
.card{background:#111827;border:1px solid #1f2937;border-radius:14px;padding:22px}input,button{font:inherit}input[type=password],input[type=file]{width:100%;margin:6px 0 14px;padding:10px;border-radius:8px;border:1px solid #374151;background:#0b0f19;color:#e5e7eb;box-sizing:border-box}
button{background:#6366f1;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-weight:600;cursor:pointer}.muted{color:#9ca3af;font-size:13px}pre{white-space:pre-wrap;background:#0b0f19;padding:12px;border-radius:8px}label{font-weight:600}</style></head>
<body><h2>Import from Google Sheets</h2><div class="card">${on ? `
<p class="muted">In your Orbix Google Sheet: File → Download → Microsoft Excel (.xlsx). Upload it here. <b>This replaces everything in the website's database</b> with the sheet's data.</p>
<form id="f"><label>Setup key</label><input type="password" name="key" required><label>Sheet file (.xlsx)</label><input type="file" name="file" accept=".xlsx" required>
<label><input type="checkbox" name="ok" required> Replace all data in the database</label><br><br><button>Import</button></form><pre id="out" class="muted"></pre>
<script>document.getElementById('f').onsubmit=async e=>{e.preventDefault();const f=e.target,o=document.getElementById('out');o.textContent='Importing…';
try{const r=await fetch('/setup/import',{method:'POST',headers:{'X-Setup-Key':f.key.value,'Content-Type':'application/octet-stream'},body:f.file.files[0]});const d=await r.json();
o.textContent=d.ok?'Done.\\n\\n'+d.report.join('\\n')+'\\n\\nOpen /admin and log in with your usual admin ID and password.':'Error: '+d.error;}catch(err){o.textContent='Error: '+err.message;}};</script>`
    : `<p>Import is switched off. To use it, add an environment variable <b>SETUP_KEY</b> (any long password) to the website, redeploy, then open this page again. Remove it after importing.</p>`}
</div></body></html>`);
});
app.post('/setup/import', async (req, res) => {
  try {
    if (!process.env.SETUP_KEY || !safeEq(req.get('x-setup-key') || '', process.env.SETUP_KEY)) throw new Error('Wrong setup key.');
    const file = await readBody(req, 20e6);
    if (!Buffer.isBuffer(file) || !file.length) throw new Error('No file received.');
    await ensureSchema();
    const c = await getPool().connect();
    let report;
    try { report = await require('./lib/importer').importWorkbook(c, file); } finally { c.release(); }
    res.json({ ok: true, report });
  } catch (e) { console.error(e); res.status(400).json({ ok: false, error: e.message }); }
});

app.get('/favicon.ico', (req, res) => res.status(204).end());
app.get('/healthz', async (req, res) => {
  try { await getPool().query('SELECT 1'); res.json({ ok: true }); } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

module.exports = app;
