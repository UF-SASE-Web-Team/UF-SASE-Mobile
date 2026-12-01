import {
  buildRows,
  parseCsv,
  parseSheetTimestamp,
  readResponses,
  summarize,
} from '../../../scripts/import-form-checkins.ts';

const EVENT_QUESTION = 'What is the name of the event you are attending?';
const events = [
  { id: 'gbm4', title: 'SASE GBM 4', starts_at: '2026-11-18T23:30:00Z' },
  { id: 'gbm3', title: 'SASE GBM 3 w/ J&J', starts_at: '2026-11-03T23:30:00Z' },
  { id: 'symposium', title: 'SASE Research & Poster Symposium', starts_at: '2026-11-19T22:00:00Z' },
];

describe('form check-in import', () => {
  it('parses quoted CSV fields with commas, quotes and line breaks', () => {
    expect(parseCsv('a,"b, ""c""\nd"\r\ne,f\n')).toEqual([
      ['a', 'b, "c"\nd'],
      ['e', 'f'],
    ]);
  });

  it('reads sheet timestamps as Gainesville time, across daylight saving', () => {
    expect(parseSheetTimestamp('11/18/2026 18:42:07')?.toISOString()).toBe(
      '2026-11-18T23:42:07.000Z',
    );
    expect(parseSheetTimestamp('9/1/2026 18:00:00')?.toISOString()).toBe(
      '2026-09-01T22:00:00.000Z',
    );
    expect(parseSheetTimestamp('yesterday')).toBeNull();
  });

  it('keeps valid responses and counts unreadable ones as skipped', () => {
    const { responses, skipped } = readResponses([
      ['Timestamp', 'UFID', 'First name', EVENT_QUESTION],
      ['11/18/2026 18:42:07', '1234-5678', 'Alice', '11/18 GBM 4: SASECraft'],
      ['11/18/2026 18:43:00', '1234', 'Bob', '11/18 GBM 4: SASECraft'],
      ['11/18/2026 18:44:00', '87654321', 'Cara', ''],
    ]);
    expect(responses).toEqual([
      {
        ufid: '12345678',
        eventLabel: '11/18 GBM 4: SASECraft',
        submittedAt: '2026-11-18T23:42:07.000Z',
      },
    ]);
    expect(skipped).toBe(2);
  });

  it('refuses a sheet without the expected columns', () => {
    expect(() => readResponses([['Name', 'Email']])).toThrow(/UFID/);
  });

  it('matches a late response by the event name, not by when it was sent', () => {
    const rows = buildRows(
      [
        { ufid: '11112222', eventLabel: '11/3 GBM 3', submittedAt: '2026-11-03T23:50:00.000Z' },
        // Filled out during the symposium, two weeks after GBM 3.
        { ufid: '33334444', eventLabel: '11/3 GBM 3', submittedAt: '2026-11-19T22:10:00.000Z' },
        // A free-typed answer that names no event.
        { ufid: '55556666', eventLabel: 'Yes', submittedAt: '2026-11-19T22:10:00.000Z' },
      ],
      events,
    );
    expect(rows.map((row) => row.event_id)).toEqual(['gbm3', 'gbm3', null]);
  });

  it('matches an activity answer to the event it was part of', () => {
    const rows = buildRows(
      [
        {
          ufid: '11112222',
          eventLabel: '11/13 Cozy Cardmaking',
          submittedAt: '2026-11-13T22:30:00.000Z',
        },
      ],
      [...events, { id: 'blood', title: 'SASE Blood Drive', starts_at: '2026-11-13T22:00:00Z' }],
    );
    expect(rows.map((row) => row.event_id)).toEqual(['blood']);
  });

  it('matches responses to the event held when they were submitted', () => {
    const rows = buildRows(
      [
        {
          ufid: '12345678',
          eventLabel: '11/18 GBM 4: SASECraft',
          submittedAt: '2026-11-18T23:42:07.000Z',
        },
        {
          ufid: '12345678',
          eventLabel: '11/18 GBM 4: SASECraft',
          submittedAt: '2026-11-18T23:42:07.000Z',
        },
        { ufid: '87654321', eventLabel: '11/3 GBM 3', submittedAt: '2026-11-03T23:50:00.000Z' },
        { ufid: '87654321', eventLabel: 'Summer Cookout', submittedAt: '2026-06-01T20:00:00.000Z' },
      ],
      events,
    );
    expect(rows.map((row) => row.event_id)).toEqual(['gbm4', 'gbm3', null]);

    const summary = summarize(rows);
    expect(summary).toMatchObject({ responses: 3, uniqueUfids: 2, matched: 2 });
    expect(summary.unmatchedLabels).toEqual([['Summer Cookout', 1]]);
  });
});
