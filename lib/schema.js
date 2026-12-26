'use strict';
/**
 * Postgres tables that mirror the Google Sheet tabs one-to-one.
 * Column order = sheet column order. Every table also has `pos` (row order in the sheet).
 */
const NUM = new Set(['subtotal', 'discount', 'feePct', 'fee', 'total', 'paid', 'due', 'cost', 'profit', 'feeFlat', 'feeCost',
  'amount', 'price', 'months', 'remindersSent', 'customPrice', 'costBill', 'sellBill', 'billProfit', 'sort', 'rating', 'promoPct', 'promoDiscount',
  'readyEmail', 'verifyFix', 'discountValue', 'maxUses', 'perCustomer', 'minOrder']);
const TS = new Set(['registeredAt', 'createdAt', 'time', 'date']);          // = DATETIME_KEYS in Code.gs
const DATE = new Set(['startDate', 'expiryDate', 'lastReminder']);

const snake = k => k.replace(/[A-Z]/g, c => '_' + c.toLowerCase());

const TABLE_NAMES = {
  CUSTOMERS: 'customers', BILLS: 'invoices', PAYMENTS: 'payments', SUBS: 'subscriptions', PRODUCTS: 'products',
  REQUESTS: 'requests', EXPENSES: 'expenses', ADMINS: 'admins', LOG: 'activity_log', READY_MAILS: 'ready_mails', REVIEWS: 'reviews',
  RENEWALS: 'renewal_invoices', COUPONS: 'coupons',
};

/** Build table definitions from the SHEETS object in Code.gs */
function buildTables(SHEETS) {
  const out = {};
  Object.keys(SHEETS).forEach(K => {
    const def = SHEETS[K];
    const cols = Array.from(def.keys, (key, i) => ({
      key, col: snake(key), header: def.headers[i],
      type: NUM.has(key) ? 'num' : TS.has(key) ? 'ts' : DATE.has(key) ? 'date' : 'text',
    }));
    out[K] = { K, sheet: def.name, table: TABLE_NAMES[K] || snake(K).toLowerCase(), cols,
               newestFirst: !!def.newestFirst, appendOnly: K === 'LOG', idKey: K === 'LOG' ? null : def.keys[0] };
  });
  return out;
}

const SQL_TYPE = { num: 'numeric', ts: 'timestamp(0)', date: 'date', text: 'text' };

function ddl(T) {
  const parts = [];
  Object.values(T).forEach(t => {
    const cols = t.cols.map(c => `  ${c.col} ${SQL_TYPE[c.type]}${c.type === 'text' ? " NOT NULL DEFAULT ''" : ''}` +
      (c.key === t.idKey ? ' PRIMARY KEY' : ''));
    if (!t.idKey) cols.unshift('  id bigserial PRIMARY KEY');
    cols.push('  pos bigint NOT NULL DEFAULT 0');
    parts.push(`CREATE TABLE IF NOT EXISTS ${t.table} (\n${cols.join(',\n')}\n);`);
    // add any column that a newer version introduced (like ensureHeaders_ did for the sheet)
    t.cols.forEach(c => parts.push(`ALTER TABLE ${t.table} ADD COLUMN IF NOT EXISTS ${c.col} ${SQL_TYPE[c.type]}${c.type === 'text' ? " NOT NULL DEFAULT ''" : ''};`));
  });
  parts.push(`CREATE INDEX IF NOT EXISTS invoices_cid_idx ON invoices (cid);`);
  parts.push(`CREATE INDEX IF NOT EXISTS subscriptions_cid_idx ON subscriptions (cid);`);
  parts.push(`CREATE INDEX IF NOT EXISTS payments_invoice_idx ON payments (invoice_id);`);
  parts.push(`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL DEFAULT '');`);
  parts.push(`CREATE TABLE IF NOT EXISTS app_cache (key text PRIMARY KEY, value text NOT NULL, expires_at timestamptz NOT NULL);`);
  return parts.join('\n');
}

module.exports = { buildTables, ddl, SQL_TYPE };
