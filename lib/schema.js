'use strict';
/**
 * Postgres tables that mirror the Google Sheet tabs one-to-one.
 * Column order = sheet column order. Every table also has `pos` (row order in the sheet).
 */
const NUM = new Set(['subtotal', 'discount', 'feePct', 'fee', 'total', 'paid', 'due', 'cost', 'profit', 'feeFlat', 'feeCost',
  'amount', 'price', 'months', 'remindersSent', 'customPrice', 'costBill', 'sellBill', 'billProfit', 'sort', 'rating', 'promoPct', 'promoDiscount',
  'readyEmail', 'verifyFix', 'qty', 'discountValue', 'maxUses', 'perCustomer', 'minOrder']);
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
  // Issue Tracker (lib/issues.js). Not part of Code.gs, so these are never loaded into the Store or rewritten by it.
  parts.push(`CREATE SEQUENCE IF NOT EXISTS issues_rev;
CREATE TABLE IF NOT EXISTS issues (
  id serial PRIMARY KEY, key_hash text NOT NULL, whatsapp text NOT NULL, product text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'Open',
  preview text NOT NULL DEFAULT '', preview_from text NOT NULL DEFAULT 'customer', rev bigint NOT NULL,
  last_customer bigint NOT NULL DEFAULT 0, last_staff bigint NOT NULL DEFAULT 0, admin_seen bigint NOT NULL DEFAULT 0, customer_seen bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE issues ADD COLUMN IF NOT EXISTS resolved_at timestamptz;
ALTER TABLE issues ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'issue';
ALTER TABLE issues ADD COLUMN IF NOT EXISTS topic text NOT NULL DEFAULT '';
ALTER TABLE issues ADD COLUMN IF NOT EXISTS cid text NOT NULL DEFAULT '';
ALTER TABLE issues ADD COLUMN IF NOT EXISTS order_id text NOT NULL DEFAULT '';
CREATE SEQUENCE IF NOT EXISTS chats_id;
CREATE TABLE IF NOT EXISTS issue_keys (
  id bigserial PRIMARY KEY, issue_id int NOT NULL REFERENCES issues(id) ON DELETE CASCADE, key_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS issue_keys_issue_idx ON issue_keys (issue_id);
CREATE INDEX IF NOT EXISTS issues_rev_idx ON issues (rev);
CREATE INDEX IF NOT EXISTS issues_whatsapp_idx ON issues (whatsapp);
CREATE TABLE IF NOT EXISTS issue_messages (
  id bigserial PRIMARY KEY, issue_id int NOT NULL REFERENCES issues(id) ON DELETE CASCADE, sender text NOT NULL, body text NOT NULL DEFAULT '',
  admin_id text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE issue_messages ADD COLUMN IF NOT EXISTS seen_at timestamptz;
CREATE INDEX IF NOT EXISTS issue_messages_issue_idx ON issue_messages (issue_id, id);
CREATE TABLE IF NOT EXISTS issue_images (
  id bigserial PRIMARY KEY, issue_id int NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  message_id bigint NOT NULL UNIQUE REFERENCES issue_messages(id) ON DELETE CASCADE, type text NOT NULL, data bytea NOT NULL);
ALTER TABLE issue_images ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT '';
ALTER TABLE issue_images ADD COLUMN IF NOT EXISTS size int NOT NULL DEFAULT 0;
UPDATE issue_images SET size = octet_length(data) WHERE size = 0;
CREATE INDEX IF NOT EXISTS issue_images_issue_idx ON issue_images (issue_id);`);
  // Customer login codes and sessions (lib/otp.js). Like the Issue Tracker, never loaded into the Store. Codes and tokens are stored hashed.
  parts.push(`CREATE TABLE IF NOT EXISTS login_codes (
  id bigserial PRIMARY KEY, id_hash text NOT NULL UNIQUE, about text NOT NULL, phone text NOT NULL DEFAULT '', cid text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '',
  open_cid text NOT NULL DEFAULT '', shown_phone text NOT NULL DEFAULT '', note text NOT NULL DEFAULT '', code_mac text NOT NULL, sealed text NOT NULL DEFAULT '', tries int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE INDEX IF NOT EXISTS login_codes_about_idx ON login_codes (about);
CREATE TABLE IF NOT EXISTS customer_sessions (
  token_hash text PRIMARY KEY, phone text NOT NULL DEFAULT '', cid text NOT NULL DEFAULT '', email text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
ALTER TABLE customer_sessions ADD COLUMN IF NOT EXISTS password boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS customer_passwords (cid text PRIMARY KEY, hash text NOT NULL, set_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS password_links (
  cid text PRIMARY KEY, token_hash text NOT NULL UNIQUE, phone text NOT NULL DEFAULT '', admin_id text NOT NULL DEFAULT '', expires_at timestamptz NOT NULL);`);
  // Passwords of customers' product accounts, encrypted (lib/vault.js). Never loaded into the Store.
  parts.push(`CREATE TABLE IF NOT EXISTS account_secrets (order_id text NOT NULL, line int NOT NULL DEFAULT 0, email text NOT NULL, sealed text NOT NULL, set_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE account_secrets ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'product';
ALTER TABLE account_secrets DROP CONSTRAINT IF EXISTS account_secrets_pkey;
CREATE UNIQUE INDEX IF NOT EXISTS account_secrets_one ON account_secrets (order_id, line, email, kind);`);
  parts.push(`CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL DEFAULT '');`);
  parts.push(`CREATE TABLE IF NOT EXISTS app_cache (key text PRIMARY KEY, value text NOT NULL, expires_at timestamptz NOT NULL);`);
  return parts.join('\n');
}

module.exports = { buildTables, ddl, SQL_TYPE };
