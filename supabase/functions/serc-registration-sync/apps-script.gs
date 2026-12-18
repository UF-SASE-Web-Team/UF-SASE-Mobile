// Apps Script for the SERC registration sheet. Not deployed with the Edge
// Function: paste it into the sheet's Extensions → Apps Script.
//
// Only rows whose Payment Status is "Paid" can create an app account. Every
// trigger sends the whole sheet, so marking someone Paid (or un-marking them)
// takes effect on the next sync, and both email fields on the form work.
//
// Setup:
// 1. Project Settings → Script properties: add SYNC_URL
//    (https://<project-ref>.supabase.co/functions/v1/serc-registration-sync)
//    and SYNC_SECRET (the same value as the function's SERC_SYNC_SECRET).
// 2. Run installTriggers once and approve the permissions it asks for. It syncs
//    the sheet now, on every form submission, on every edit, and every hour as a
//    backstop for edits that don't fire a trigger (e.g. made by another script).
//
// If a form question is renamed, update COLUMNS to match its header.

const SHEET_NAME = 'Form Responses 1';

const COLUMNS = {
  emails: ['Email Address', 'Email'],
  full_name: 'Full Name (First Last)',
  school: 'College/University',
  registered_at: 'Timestamp',
  payment_status: 'Payment Status',
};

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  const sheet = SpreadsheetApp.getActiveSpreadsheet();
  ScriptApp.newTrigger('syncAll').forSpreadsheet(sheet).onFormSubmit().create();
  ScriptApp.newTrigger('syncAll').forSpreadsheet(sheet).onEdit().create();
  ScriptApp.newTrigger('syncAll').timeBased().everyHours(1).create();
  syncAll();
}

function syncAll() {
  // Edits and submissions can arrive together; send one sync at a time.
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.getSheets()[0];
    const [headerRow, ...rows] = sheet.getDataRange().getValues();
    const headers = headerRow.map((header) => String(header).trim());
    const index = (header) => {
      const i = headers.indexOf(header);
      if (i === -1) throw new Error('Column not found: ' + header);
      return i;
    };
    const at = {
      emails: COLUMNS.emails.map(index),
      full_name: index(COLUMNS.full_name),
      school: index(COLUMNS.school),
      registered_at: index(COLUMNS.registered_at),
      payment_status: index(COLUMNS.payment_status),
    };
    send(
      rows.map((row) => ({
        emails: at.emails.map((i) => row[i]),
        full_name: row[at.full_name],
        school: row[at.school],
        registered_at:
          row[at.registered_at] instanceof Date
            ? row[at.registered_at].toISOString()
            : row[at.registered_at],
        payment_status: row[at.payment_status],
      })),
    );
  } finally {
    lock.releaseLock();
  }
}

function send(registrations) {
  const props = PropertiesService.getScriptProperties();
  const response = UrlFetchApp.fetch(props.getProperty('SYNC_URL'), {
    method: 'post',
    contentType: 'application/json',
    headers: { 'x-serc-sync-secret': props.getProperty('SYNC_SECRET') },
    payload: JSON.stringify({ registrations }),
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) {
    throw new Error('SERC sync failed: ' + response.getContentText());
  }
  Logger.log(response.getContentText());
}
