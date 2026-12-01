/// <reference types="node" />

// Imports responses from the SASE Google check-in form into form_check_ins,
// so SASE Wrapped covers members who checked in through the form.
//
// Input is a CSV export of the form's responses sheet (File > Download > CSV).
// The file holds UFIDs: keep it out of the repo and delete it afterwards.
// Nothing here ever prints a UFID.

import fs from 'node:fs';

import { matchByDateAndTitle, type EventCandidate } from './lib/match-event.ts';

const FORM_TIME_ZONE = 'America/New_York';
const UFID_PATTERN = /^\d{8}$/;

export interface FormResponse {
  ufid: string;
  eventLabel: string;
  /** ISO timestamp (UTC). */
  submittedAt: string;
}

export interface FormCheckInRow {
  ufid: string;
  event_id: string | null;
  event_label: string;
  submitted_at: string;
}

/**
 * A UFID as 8 digits. Spreadsheets store UFIDs as numbers, which drops leading
 * zeros and can show them as `1.2345678E7`, so both are restored here.
 */
export function normalizeUfid(value: string): string {
  const text = value.trim();
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(text) || /^\d+\.0+$/.test(text)) {
    const number = Number(text);
    return Number.isSafeInteger(number) ? String(number).padStart(8, '0') : '';
  }
  const digits = text.replace(/\D/g, '');
  return digits.length >= 5 && digits.length < 8 ? digits.padStart(8, '0') : digits;
}

/** Parses RFC 4180 CSV, including quoted fields with commas and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  // Drop a leading byte order mark, which spreadsheet exports often add.
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"' && input[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ''));
}

/** Converts a wall-clock time in a time zone to a UTC instant. */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  timeZone: string = FORM_TIME_ZONE,
): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(guess));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  const shown = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return new Date(guess - (shown - guess));
}

/** Parses a responses-sheet timestamp such as `11/18/2026 18:42:07`. */
export function parseSheetTimestamp(value: string): Date | null {
  const match = value
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) return null;
  const [, month, day, year, hour = '0', minute = '0', second = '0'] = match;
  const date = zonedTimeToUtc(+year, +month, +day, +hour, +minute, +second);
  return Number.isNaN(date.getTime()) ? null : date;
}

function findColumn(header: string[], pattern: RegExp): number {
  return header.findIndex((title) => pattern.test(title.trim()));
}

/**
 * Reads the UFID, event and timestamp out of each response. Rows with a
 * malformed UFID, no event or an unreadable timestamp are counted as skipped.
 */
export function readResponses(rows: string[][]): { responses: FormResponse[]; skipped: number } {
  const [header, ...body] = rows;
  if (!header) throw new Error('The file is empty.');

  const timestampColumn = findColumn(header, /^timestamp$/i);
  const ufidColumn = findColumn(header, /^uf\s*id$/i);
  const eventColumn = findColumn(header, /name of the event/i);
  if (timestampColumn < 0 || ufidColumn < 0 || eventColumn < 0) {
    throw new Error(
      'Expected "Timestamp", "UFID" and "What is the name of the event you are attending?" columns.',
    );
  }

  const responses: FormResponse[] = [];
  let skipped = 0;
  for (const cells of body) {
    const ufid = normalizeUfid(cells[ufidColumn] ?? '');
    const eventLabel = (cells[eventColumn] ?? '').trim();
    const submitted = parseSheetTimestamp(cells[timestampColumn] ?? '');
    if (!UFID_PATTERN.test(ufid) || !eventLabel || !submitted) {
      skipped++;
      continue;
    }
    responses.push({ ufid, eventLabel, submittedAt: submitted.toISOString() });
  }
  return { responses, skipped };
}

/** The `11/18` at the start of a form answer such as `11/18 GBM 4: SASECraft`. */
function labelDate(label: string): { month: number; day: number; title: string } | null {
  const match = label
    .trim()
    .match(/^(\d{1,2})\/(\d{1,2})(?:\s*-\s*\d{1,2}\/\d{1,2})?\s*[-:]?\s*(.+)$/);
  if (!match) return null;
  const [, month, day, title] = match;
  if (+month < 1 || +month > 12 || +day < 1 || +day > 31) return null;
  return { month: +month, day: +day, title };
}

/** The calendar day (UF local time) a response was submitted on, as `YYYY-M-D`. */
function localDay(iso: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: FORM_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Form answers that name an activity instead of its event. The card-making was
 * the arts-and-crafts social before the Blood Drive (same hour, Reitz Union).
 */
export const LABEL_EVENT_TITLES: Record<string, string> = {
  '11/13 Cozy Cardmaking': 'SASE Blood Drive',
};

/**
 * Matches each distinct form answer to an app event. Everyone who picked the
 * same answer attended the same event, so the answer is matched once: by the
 * date written in it (`11/18 GBM 4`), or else by the day most of its responses
 * came in. A member who fills the form out days late still lands on the right
 * event.
 */
export function matchLabels(
  responses: FormResponse[],
  events: EventCandidate[],
): Map<string, string | null> {
  const days = new Map<string, Map<string, number>>();
  for (const response of responses) {
    const counts = days.get(response.eventLabel) ?? new Map<string, number>();
    const day = localDay(response.submittedAt);
    counts.set(day, (counts.get(day) ?? 0) + 1);
    days.set(response.eventLabel, counts);
  }

  const matches = new Map<string, string | null>();
  for (const [label, counts] of days) {
    const [busiest] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    const [year, month, day] = busiest.split('-').map(Number);
    const written = labelDate(label);
    const at = written
      ? zonedTimeToUtc(year, written.month, written.day, 12, 0, 0)
      : zonedTimeToUtc(year, month, day, 12, 0, 0);
    // Free-typed answers ("Yes") must share a word with the event to count.
    const title = LABEL_EVENT_TITLES[label] ?? written?.title ?? label;
    matches.set(label, matchByDateAndTitle(title, at, events, undefined, 1));
  }
  return matches;
}

/** Turns responses into table rows, dropping exact duplicates. */
export function buildRows(responses: FormResponse[], events: EventCandidate[]): FormCheckInRow[] {
  const matches = matchLabels(responses, events);
  const rows = new Map<string, FormCheckInRow>();
  for (const response of responses) {
    const key = `${response.ufid}|${response.eventLabel}|${response.submittedAt}`;
    if (rows.has(key)) continue;
    rows.set(key, {
      ufid: response.ufid,
      event_id: matches.get(response.eventLabel) ?? null,
      event_label: response.eventLabel,
      submitted_at: response.submittedAt,
    });
  }
  return [...rows.values()];
}

export interface ImportSummary {
  responses: number;
  uniqueUfids: number;
  matched: number;
  /** Form answers with no matching app event, with how many responses each has. */
  unmatchedLabels: [label: string, count: number][];
}

export function summarize(rows: FormCheckInRow[]): ImportSummary {
  const unmatched = new Map<string, number>();
  for (const row of rows) {
    if (!row.event_id) unmatched.set(row.event_label, (unmatched.get(row.event_label) ?? 0) + 1);
  }
  return {
    responses: rows.length,
    uniqueUfids: new Set(rows.map((row) => row.ufid)).size,
    matched: rows.filter((row) => row.event_id).length,
    unmatchedLabels: [...unmatched.entries()].sort((a, b) => b[1] - a[1]),
  };
}

function printHelp(): void {
  console.log(`
Imports SASE Google check-in form responses for SASE Wrapped.

Usage:
  node scripts/import-form-checkins.ts --file=<responses.csv> [--dry-run]

Environment:
  SUPABASE_URL                 Project URL (local: http://127.0.0.1:54321)
  SUPABASE_SERVICE_ROLE_KEY    Service role key for that project

Options:
  --file=<path>   CSV export of the form's responses sheet
  --dry-run       Match events and print the summary without writing
`);
}

export async function runImportCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const file = argv.find((arg) => arg.startsWith('--file='))?.slice('--file='.length);
  const dryRun = argv.includes('--dry-run') || argv.includes('-d');
  if (argv.includes('--help') || argv.includes('-h') || !file) {
    printHelp();
    if (!file && !argv.includes('--help') && !argv.includes('-h')) process.exitCode = 1;
    return;
  }

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');

  const { responses, skipped } = readResponses(parseCsv(fs.readFileSync(file, 'utf8')));

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: events, error: eventsError } = await supabase
    .from('events')
    .select('id, title, starts_at');
  if (eventsError) throw eventsError;

  const rows = buildRows(responses, events ?? []);
  const summary = summarize(rows);

  console.log(`Target: ${url}`);
  console.log(`Responses read: ${summary.responses} (${skipped} skipped as unreadable)`);
  console.log(`Unique UFIDs: ${summary.uniqueUfids}`);
  console.log(`Matched to an app event: ${summary.matched}`);
  if (summary.unmatchedLabels.length > 0) {
    console.log('No matching app event (kept, but not counted until the event exists):');
    for (const [label, count] of summary.unmatchedLabels) console.log(`  ${count} x ${label}`);
  }

  if (dryRun) {
    console.log('Dry run: nothing was written.');
    return;
  }

  const BATCH = 500;
  for (let start = 0; start < rows.length; start += BATCH) {
    const { error } = await supabase
      .from('form_check_ins')
      .upsert(rows.slice(start, start + BATCH), { onConflict: 'ufid,event_label,submitted_at' });
    if (error) throw error;
  }
  console.log(`Imported ${rows.length} responses.`);
}

const isMain =
  (typeof require !== 'undefined' && require.main === module) ||
  Boolean(process.argv[1] && process.argv[1].includes('import-form-checkins'));

if (isMain) {
  runImportCli().catch((err) => {
    console.error('Import failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
