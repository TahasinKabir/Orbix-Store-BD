'use strict';
/**
 * Imports a Google Sheet downloaded as .xlsx (File → Download → Microsoft Excel) into Postgres.
 * Every tab is matched by name (User Details, Invoices, Payments, Subscriptions, Products, Requests, Expenses, Admins, Log)
 * and every column by its header title, so sheets from older Orbix versions with fewer columns also work.
 * Optional tab "Settings Export" (Key | Value) brings over Script Properties (settings, policy, contacts).
 */
const ExcelJS = require('exceljs');
const { T } = require('./runtime');
const { toDb } = require('./values');

const pad = n => String(n).padStart(2, '0');
function cellValue(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {   // exceljs gives the sheet's wall-clock time as UTC
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())} ${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}:${pad(v.getUTCSeconds())}`;
  }
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map(x => x.text).join('');
    if ('result' in v) return cellValue(v.result);
    if ('text' in v) return cellValue(v.text);
    if (v.error) return '';
    return '';
  }
  return v;
}

async function parseWorkbook(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const report = [], data = {}, props = {};
  const norm = s => String(s || '').trim().toLowerCase();
  for (const t of Object.values(T)) {
    const ws = wb.worksheets.find(w => norm(w.name) === norm(t.sheet));
    if (!ws) { report.push(`Tab "${t.sheet}" not found, ${t.table} left empty.`); data[t.K] = []; continue; }
    const head = [];
    ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { head[i] = norm(cellValue(c.value)); });
    const colIdx = t.cols.map((c, i) => { const j = head.indexOf(norm(c.header)); return j > 0 ? j : (head.length <= 1 ? i + 1 : -1); });
    const missing = t.cols.filter((c, i) => colIdx[i] < 0).map(c => c.header);
    const rows = [], seen = new Set(); let bad = 0, dup = 0;
    for (let r = 2; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const raw = colIdx.map(j => (j > 0 ? cellValue(row.getCell(j).value) : ''));
      if (raw[0] === '' || raw[0] === null) continue;
      const v = t.cols.map((c, i) => {
        const x = toDb(c.type, typeof raw[i] === 'string' && c.type !== 'text' ? raw[i].trim() : raw[i]);
        if (x === null && raw[i] !== '' && c.type !== 'text') bad++;
        return x;
      });
      if (t.idKey) { const k = String(v[0]); if (seen.has(k)) { dup++; continue; } seen.add(k); }
      rows.push({ pos: rows.length, v });
    }
    data[t.K] = rows;
    report.push(`${t.sheet} → ${t.table}: ${rows.length} rows` + (missing.length ? ` (columns not in sheet, left empty: ${missing.join(', ')})` : '') +
      (dup ? `, ${dup} duplicate IDs skipped` : '') + (bad ? `, ${bad} cells were not a valid number/date and were left empty` : ''));
  }
  const ps = wb.worksheets.find(w => norm(w.name) === 'settings export');
  if (ps) {
    for (let r = 2; r <= ps.rowCount; r++) {
      const k = String(cellValue(ps.getRow(r).getCell(1).value)).trim();
      if (k) props[k] = String(cellValue(ps.getRow(r).getCell(2).value));
    }
    report.push(`Settings Export → app_settings: ${Object.keys(props).length} settings`);
  } else report.push('No "Settings Export" tab: business/payment settings and Policy start from the defaults (edit them in Settings).');
  return { data, props, report };
}

/** Replaces all data in the database with the workbook's data (one transaction). */
async function importWorkbook(client, buffer) {
  const { data, props, report } = await parseWorkbook(buffer);
  if (!data.ADMINS.length) throw new Error('The file has no "Admins" tab with logins, so nobody could log in after the import. Unhide the Admins tab in Google Sheets and download again.');
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(727002)');
    for (const t of Object.values(T)) {
      await client.query(`DELETE FROM ${t.table}`);
      const cols = ['pos'].concat(t.cols.map(c => c.col));
      const json = data[t.K].map(r => { const o = { pos: r.pos }; t.cols.forEach((c, i) => { o[c.col] = r.v[i] === null && c.type === 'text' ? '' : r.v[i]; }); return o; });
      for (let i = 0; i < json.length; i += 2000) {
        await client.query(`INSERT INTO ${t.table} (${cols.join(',')}) SELECT ${cols.join(',')} FROM json_populate_recordset(null::${t.table}, $1::json)`,
          [JSON.stringify(json.slice(i, i + 2000))]);
      }
    }
    if (Object.keys(props).length) {
      await client.query('DELETE FROM app_settings');
      for (const [k, v] of Object.entries(props)) await client.query('INSERT INTO app_settings(key, value) VALUES ($1, $2)', [k, v]);
    }
    await client.query('DELETE FROM app_cache');
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
  return report;
}

module.exports = { parseWorkbook, importWorkbook };
