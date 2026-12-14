// Apps Script for the SERC registration sheet. Not deployed with the Edge
// Function: paste it into the sheet's Extensions → Apps Script.
//
// Setup:
// 1. Project Settings → Script properties: add SYNC_URL
//    (https://<project-ref>.supabase.co/functions/v1/serc-registration-sync)
//    and SYNC_SECRET (the same value as the function's SERC_SYNC_SECRET).
// 2. Set the COLUMNS below to the sheet's header names.
// 3. Run syncAll once to send everyone who already registered.
// 4. Triggers → Add trigger: onFormSubmit, event source "From spreadsheet",
//    event type "On form submit".

const COLUMNS = {
  email: 'Email Address',
  full_name: 'Full Name',
  school: 'School',
  registered_at: 'Timestamp',
};

function onFormSubmit(e) {
  const named = e.namedValues;
  const pick = (header) => (named[header] ? named[header][0] : null);
  send([
    {
      email: pick(COLUMNS.email),
      full_name: pick(COLUMNS.full_name),
      school: pick(COLUMNS.school),
      registered_at: pick(COLUMNS.registered_at),
    },
  ]);
}

function syncAll() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  const [headers, ...rows] = sheet.getDataRange().getValues();
  const index = (header) => {
    const i = headers.indexOf(header);
    if (i === -1) throw new Error('Column not found: ' + header);
    return i;
  };
  const at = {
    email: index(COLUMNS.email),
    full_name: index(COLUMNS.full_name),
    school: index(COLUMNS.school),
    registered_at: index(COLUMNS.registered_at),
  };
  send(
    rows.map((row) => ({
      email: row[at.email],
      full_name: row[at.full_name],
      school: row[at.school],
      registered_at:
        row[at.registered_at] instanceof Date
          ? row[at.registered_at].toISOString()
          : row[at.registered_at],
    })),
  );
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
