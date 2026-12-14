import {
  MAX_ROWS,
  parseRegistrations,
} from '../../../supabase/functions/serc-registration-sync/registrations';

describe('SERC registration sync parsing', () => {
  it('normalizes emails and keeps the sheet details', () => {
    const { rows, skipped } = parseRegistrations({
      registrations: [
        {
          email: '  Taylor@USF.edu ',
          full_name: ' Taylor   Bull ',
          school: 'University of South Florida',
          registered_at: '2027-01-05T15:30:00.000Z',
        },
      ],
    });
    expect(skipped).toBe(0);
    expect(rows).toEqual([
      {
        email: 'taylor@usf.edu',
        full_name: 'Taylor Bull',
        school: 'University of South Florida',
        registered_at: '2027-01-05T15:30:00.000Z',
      },
    ]);
  });

  it('skips rows without a usable email instead of failing the batch', () => {
    const { rows, skipped } = parseRegistrations({
      registrations: [{ email: '' }, { email: 'not-an-email' }, null, { email: 'a@b.co' }],
    });
    expect(rows.map((row) => row.email)).toEqual(['a@b.co']);
    expect(skipped).toBe(3);
  });

  it('keeps the later row when someone registers twice', () => {
    const { rows } = parseRegistrations({
      registrations: [
        { email: 'sam@ufl.edu', school: 'UF' },
        { email: 'SAM@ufl.edu', school: 'University of Florida' },
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0].school).toBe('University of Florida');
  });

  it('drops unreadable timestamps and blank details', () => {
    const { rows } = parseRegistrations({
      registrations: [{ email: 'a@b.co', full_name: '  ', registered_at: 'whenever' }],
    });
    expect(rows[0]).toMatchObject({ full_name: null, school: null, registered_at: null });
  });

  it('rejects a body without a list or with too many rows', () => {
    expect(() => parseRegistrations({})).toThrow();
    expect(() => parseRegistrations(null)).toThrow();
    expect(() =>
      parseRegistrations({ registrations: Array(MAX_ROWS + 1).fill({ email: 'a@b.co' }) }),
    ).toThrow();
  });
});
