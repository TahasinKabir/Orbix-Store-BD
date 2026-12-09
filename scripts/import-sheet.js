// Command-line import (alternative to the /setup page):
//   DATABASE_URL="postgres://..." node scripts/import-sheet.js "Orbix.xlsx"
// Replaces all data in the database with the sheet's data.
const fs = require('fs');
const { ensureSchema, getPool } = require('../lib/db');
const { importWorkbook } = require('../lib/importer');
(async () => {
  const f = process.argv[2];
  if (!f || !fs.existsSync(f)) { console.error('Usage: node scripts/import-sheet.js <sheet.xlsx>'); process.exit(1); }
  await ensureSchema();
  const c = await getPool().connect();
  try { (await importWorkbook(c, fs.readFileSync(f))).forEach(l => console.log(l)); } finally { c.release(); await getPool().end(); }
})().catch(e => { console.error('Import failed:', e.message); process.exit(1); });
