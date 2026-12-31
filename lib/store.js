'use strict';
/**
 * Store = one request's copy of the data. Loaded from Postgres in one query, changed in memory by Code.gs,
 * then written back inside the same transaction (which holds an advisory lock, like LockService did).
 */
const { toDb, fromDb } = require('./values');
const vault = require('./vault');

class Store {
  constructor(T) {
    this.T = T; this.tables = {}; this.props = {}; this.propsDirty = new Set();
    this.cache = {}; this.cacheDirty = new Set(); this.sent = 0; this.baseUrl = '';
    this.newPassword = null;   // { cid, hash } of an account made by this request, saved together with it
    this.vault = null;         // { orderId, list } account passwords that came with this order (lib/vault.js), saved together with it
    this.logPurge = [];   // CIDs whose log lines must be deleted (auto-deleted customers)
  }

  static loadSql(T) {
    const sel = Object.values(T).filter(t => !t.appendOnly).map(t =>
      `(SELECT coalesce(json_agg(json_build_array(${['pos'].concat(t.cols.map(c => c.col)).join(',')}) ORDER BY pos), '[]'::json) FROM ${t.table}) AS "${t.K}"`);
    sel.push(`(SELECT coalesce(json_object_agg(key, value), '{}'::json) FROM app_settings) AS "_props"`);
    sel.push(`(SELECT coalesce(json_object_agg(key, json_build_array(value, extract(epoch from expires_at))), '{}'::json) FROM app_cache WHERE expires_at > now()) AS "_cache"`);
    sel.push(`(SELECT coalesce(json_agg(cid), '[]'::json) FROM customer_passwords) AS "_locked"`);   // who has a password, never the password's hash
    return 'SELECT ' + sel.join(',\n');
  }

  async load(client) {
    const { rows: [r] } = await client.query(Store.loadSql(this.T));
    Object.values(this.T).forEach(t => {
      const raw = t.appendOnly ? [] : r[t.K];
      this.tables[t.K] = { t, rows: raw.map(a => ({ pos: Number(a[0]), v: a.slice(1) })), appended: [], rewrite: false };
    });
    this.locked = new Set(r._locked);
    this.props = r._props || {};
    Object.entries(r._cache || {}).forEach(([k, [v, exp]]) => { this.cache[k] = { v, exp: Number(exp) * 1000 }; });
    return this;
  }

  /* ---- sheet-like API used by Code.gs ---- */
  read(t) {
    return this.tables[t.K].rows
      .filter(r => r.v[0] !== null && r.v[0] !== '')
      .map(r => { const o = {}; t.cols.forEach((c, i) => { o[c.key] = fromDb(c.type, r.v[i]); }); return o; });
  }
  append(t, obj) {
    const tb = this.tables[t.K];
    const v = t.cols.map(c => toDb(c.type, obj[c.key]));
    const ps = tb.rows.map(r => r.pos);
    const pos = t.newestFirst ? (ps.length ? Math.min(...ps) - 1 : 0) : (ps.length ? Math.max(...ps) + 1 : 0);
    const row = { pos, v };
    if (t.newestFirst) tb.rows.unshift(row); else tb.rows.push(row);
    tb.appended.push(row);
  }
  update(t, key, patch) {
    const tb = this.tables[t.K];
    const row = tb.rows.find(r => String(r.v[0] === null ? '' : r.v[0]) === String(key));
    if (!row) throw new Error('Record ' + key + ' not found.');
    t.cols.forEach((c, i) => { if (patch[c.key] !== undefined) row.v[i] = toDb(c.type, patch[c.key]); });
    tb.rewrite = true;
  }
  deleteWhere(t, test) {
    const tb = this.tables[t.K];
    const keep = tb.rows.filter(r => !test(r.v.map((x, i) => String(fromDb(t.cols[i].type, x)))));
    if (keep.length !== tb.rows.length) { tb.rows = keep; tb.rewrite = true; }
  }

  getProp(k) { return Object.prototype.hasOwnProperty.call(this.props, k) ? this.props[k] : null; }
  setProp(k, v) { if (v === null) delete this.props[k]; else this.props[k] = String(v); this.propsDirty.add(k); }
  allProps() { return Object.assign({}, this.props); }
  cacheGet(k) { const e = this.cache[k]; return e && e.exp > Date.now() ? e.v : null; }
  cachePut(k, v, ttl) {
    if (v === null) delete this.cache[k];
    else this.cache[k] = { v: String(v), exp: Date.now() + Math.min(Number(ttl) || 600, 21600) * 1000 };
    this.cacheDirty.add(k);
  }

  /** True when running a function left anything to write back (used by readStore in db.js) */
  dirty() {
    return this.propsDirty.size > 0 || this.cacheDirty.size > 0 || this.logPurge.length > 0 ||
      Object.values(this.tables).some(tb => tb.rewrite || tb.appended.length > 0);
  }

  /* ---- write changes back ---- */
  async save(client) {
    if (this.newPassword) await client.query('INSERT INTO customer_passwords(cid, hash) VALUES ($1, $2) ON CONFLICT (cid) DO UPDATE SET hash = EXCLUDED.hash, set_at = now()', [this.newPassword.cid, this.newPassword.hash]);
    for (const tb of Object.values(this.tables)) {
      const t = tb.t;
      const colList = ['pos'].concat(t.cols.map(c => c.col));
      const insert = async rows => {
        if (!rows.length) return;
        const data = rows.map(r => { const o = { pos: r.pos }; t.cols.forEach((c, i) => { o[c.col] = r.v[i] === null && c.type === 'text' ? '' : r.v[i]; }); return o; });
        // Several rows with the same ID would break the primary key: keep the first, like findRow_ does.
        const seen = new Set();
        const uniq = t.idKey ? data.filter(o => { const k = o[t.cols[0].col]; if (seen.has(k)) return false; seen.add(k); return true; }) : data;
        await client.query(`INSERT INTO ${t.table} (${colList.join(',')}) SELECT ${colList.join(',')} FROM json_populate_recordset(null::${t.table}, $1::json)`, [JSON.stringify(uniq)]);
      };
      if (tb.rewrite) {
        await client.query(`DELETE FROM ${t.table}`);
        await insert(tb.rows.filter(r => r.v[0] !== null && r.v[0] !== ''));
      } else if (tb.appended.length) {
        await insert(tb.appended);
      }
    }
    if (this.vault) await vault.save(client, this.vault);
    if (this.vault || this.tables.REQUESTS.rewrite) await vault.sweep(client);
    if (this.logPurge.length) {
      // Log lines that name a deleted customer: written by them, or the CID as a whole word in the details
      await client.query(`DELETE FROM activity_log l USING unnest($1::text[]) AS c(cid)
        WHERE l.actor = c.cid OR l.details ~ ('(^|[^A-Z0-9])' || c.cid || '([^A-Z0-9]|$)')`, [this.logPurge]);
    }
    for (const k of this.propsDirty) {
      if (k in this.props) await client.query('INSERT INTO app_settings(key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, this.props[k]]);
      else await client.query('DELETE FROM app_settings WHERE key = $1', [k]);
    }
    for (const k of this.cacheDirty) {
      const e = this.cache[k];
      if (e) await client.query('INSERT INTO app_cache(key, value, expires_at) VALUES ($1,$2,to_timestamp($3)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at', [k, e.v, e.exp / 1000]);
      else await client.query('DELETE FROM app_cache WHERE key = $1', [k]);
    }
    if (this.cacheDirty.size && Math.random() < 0.05) await client.query('DELETE FROM app_cache WHERE expires_at < now()');
  }
}

module.exports = { Store };
