/**
 * OPTIONAL, run once in your OLD Apps Script project before downloading the sheet.
 * Copies your saved Settings (business + payment details, Policy & Rules, notification emails, WhatsApp)
 * into a tab called "Settings Export", so the website import brings them over too.
 *   Apps Script editor → + → Script → paste this → select exportSettingsForWebsite → Run.
 */
function exportSettingsForWebsite() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName('Settings Export') || ss.insertSheet('Settings Export');
  sh.clear();
  const p = PropertiesService.getScriptProperties().getProperties();
  const rows = [['Key', 'Value']].concat(Object.keys(p).map(function (k) { return [k, p[k]]; }));
  sh.getRange(1, 1, rows.length, 2).setNumberFormat('@').setValues(rows);
  ss.getSheetByName('Admins') && ss.getSheetByName('Admins').showSheet();   // the import needs the Admins tab
  Logger.log('Exported ' + (rows.length - 1) + ' settings. Now File → Download → Microsoft Excel (.xlsx).');
}
