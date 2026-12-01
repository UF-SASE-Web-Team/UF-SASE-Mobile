import { applicationStatus, validateApplicationDraft } from '@/lib/programApplication';

describe('program applications', () => {
  const now = new Date('2026-12-01T17:00:00Z');
  const day = 24 * 60 * 60 * 1000;
  const iso = (offset: number) => new Date(now.getTime() + offset).toISOString();

  it('matches what Home shows: open from the opening date until the deadline', () => {
    const base = { application_url: 'https://forms.gle/a', opens_at: null, closes_at: null };
    expect(applicationStatus({ ...base, application_url: null }, now).state).toBe('none');
    expect(applicationStatus(base, now)).toEqual({ state: 'open', label: 'Open' });
    expect(applicationStatus({ ...base, opens_at: iso(day) }, now).state).toBe('upcoming');
    expect(applicationStatus({ ...base, closes_at: iso(day) }, now).label).toMatch(/^Open until /);
    expect(applicationStatus({ ...base, closes_at: iso(-day) }, now).state).toBe('closed');
  });

  it('needs a link before dates and a deadline after the opening', () => {
    expect(validateApplicationDraft({ url: '', opensAt: now, closesAt: null })).toEqual({
      url: expect.any(String),
    });
    expect(
      validateApplicationDraft({
        url: 'forms.gle/a',
        opensAt: now,
        closesAt: new Date(now.getTime() - day),
      }),
    ).toEqual({ closesAt: expect.any(String) });
    expect(
      validateApplicationDraft({ url: 'http://not secure', opensAt: null, closesAt: null }),
    ).toEqual({
      url: expect.any(String),
    });
    expect(validateApplicationDraft({ url: '', opensAt: null, closesAt: null })).toEqual({});
  });
});
