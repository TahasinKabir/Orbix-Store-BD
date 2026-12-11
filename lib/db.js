'use strict';
const { Pool, types } = require('pg');
const { ddl } = require('./schema');
const { T, call } = require('./runtime');
const { Store } = require('./store');

types.setTypeParser(1114, s => s);   // timestamp → plain text (wall-clock time, business time zone)
types.setTypeParser(1082, s => s);   // date → 'yyyy-MM-dd'

let pool = null;
function getPool() {
  if (pool) return pool;
  const cs = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!cs) throw new Error('DATABASE_URL is not set. Add your Neon connection string as an environment variable.');
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(cs);
  pool = new Pool({ connectionString: cs, max: 3, ssl: local ? false : { rejectUnauthorized: true }, idleTimeoutMillis: 10000 });
  return pool;
}

let ready = null;
/** Creates the tables (safe to run every start) and the first admin + product catalog on an empty database. */
function ensureSchema() {
  if (!ready) ready = (async () => {
    const c = await getPool().connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT pg_advisory_xact_lock(727001)');   // transaction-scoped: safe with Neon's pooled connection
      await c.query(ddl(T));
      // Notifications (admin bell) need a growing id on the log; rows written before get one in table order.
      const { rows: hasId } = await c.query("SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'activity_log' AND column_name = 'id'");
      if (!hasId.length) await c.query('ALTER TABLE activity_log ADD COLUMN id bigserial');
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    await withStore(s => { if (!s.read(T.ADMINS).length && !s.read(T.PRODUCTS).length) call(s, 'setup', []); });
  })().catch(e => { ready = null; throw e; });
  return ready;
}

/** Load all data, run fn(store) synchronously, save changes. One request at a time (advisory lock). */
async function withStore(fn, baseUrl) {
  const c = await getPool().connect();
  let store, result, failed = null;
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(727002)');
    store = await new Store(T).load(c);
    store.baseUrl = baseUrl || '';
    try { result = fn(store); } catch (e) { failed = e; }
    // Like Apps Script, whatever was written to the sheet before an error stays written.
    await store.save(c);
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { c.release(); }
  if (failed) throw failed;
  return { result, store };
}

module.exports = { getPool, ensureSchema, withStore };
