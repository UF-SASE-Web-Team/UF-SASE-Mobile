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
          payment_status: ' paid ',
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
        paid: true,
      },
    ]);
  });

  it('only counts a registration as paid when Payment Status says Paid', () => {
    const { rows } = parseRegistrations({
      registrations: [
        { email: 'a@b.co', payment_status: 'Pending' },
        { email: 'c@d.co', payment_status: '' },
        { email: 'e@f.co' },
      ],
    });
    expect(rows.map((row) => row.paid)).toEqual([false, false, false]);
  });

  it('registers every address a row gives, including two in one cell', () => {
    const { rows, skipped } = parseRegistrations({
      registrations: [
        {
          emails: ['Sam@gmail.com', 'sam@ufl.edu / sam.gator@ufl.edu', 'SAM@gmail.com'],
          payment_status: 'Paid',
        },
      ],
    });
    expect(skipped).toBe(0);
    expect(rows.map((row) => [row.email, row.paid])).toEqual([
      ['sam@gmail.com', true],
      ['sam@ufl.edu', true],
      ['sam.gator@ufl.edu', true],
    ]);
  });

  it('stays paid when a later submission from the same email is not marked paid', () => {
    const { rows } = parseRegistrations({
      registrations: [
        { email: 'sam@ufl.edu', payment_status: 'Paid', registered_at: '2027-01-01T00:00:00Z' },
        { email: 'sam@ufl.edu', payment_status: '', registered_at: '2027-01-03T00:00:00Z' },
      ],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ paid: true, registered_at: '2027-01-01T00:00:00.000Z' });
  });

  it('skips rows without a usable email instead of failing the batch', () => {
    const { rows, skipped } = parseRegistrations({
      registrations: [
        { email: '' },
        { email: 'not-an-email' },
        { emails: ['', null] },
        null,
        { email: 'a@b.co' },
      ],
    });
    expect(rows.map((row) => row.email)).toEqual(['a@b.co']);
    expect(skipped).toBe(4);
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
