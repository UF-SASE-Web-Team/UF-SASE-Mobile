import { supabase } from '@/lib/supabase';
import { getWrapped, getWrappedSeason } from '@/services/wrapped';

const mockRpc = (result: { data: unknown; error: unknown }) => {
  const maybeSingle = jest.fn().mockResolvedValue(result);
  (supabase.rpc as jest.Mock).mockReturnValue({ maybeSingle });
};

describe('getWrapped', () => {
  afterEach(() => jest.clearAllMocks());

  it('reads the recap and resolves the first event photo to a URL', async () => {
    mockRpc({
      data: {
        term_name: 'Fall 2026',
        events_attended: 3,
        events_held: 10,
        points: 4,
        top_type: 'social',
        type_counts: [
          { type: 'social', count: 2 },
          { type: 'gbm', count: 1 },
        ],
        first_event_title: 'Social A',
        first_event_at: '2026-09-01T22:00:00Z',
        first_event_photo: 'event-photos/a.webp',
        highlights: [{ title: 'GBM', type: 'gbm', starts_at: '2026-09-02T22:00:00Z' }],
        attendance_rank: 2,
        attendees: 40,
        programs: ['Interns', 'SWEET'],
      },
      error: null,
    });

    const summary = await getWrapped();

    expect(supabase.rpc).toHaveBeenCalledWith('get_wrapped');
    expect(summary).toMatchObject({
      eventsAttended: 3,
      topType: 'social',
      typeCounts: [
        { type: 'social', count: 2 },
        { type: 'gbm', count: 1 },
      ],
      highlights: [{ title: 'GBM', type: 'gbm', startsAt: '2026-09-02T22:00:00Z' }],
      programs: ['Interns', 'SWEET'],
    });
    expect(summary?.firstEventPhotoUrl).toMatch(/public-assets\/event-photos\/a\.webp$/);
  });

  it('copes with a member who has no check-ins', async () => {
    mockRpc({
      data: {
        term_name: 'Fall 2026',
        events_attended: 0,
        events_held: 10,
        points: 0,
        top_type: null,
        type_counts: [],
        first_event_title: null,
        first_event_at: null,
        first_event_photo: null,
        highlights: [],
        attendance_rank: null,
        attendees: 40,
        programs: [],
      },
      error: null,
    });
    await expect(getWrapped()).resolves.toMatchObject({
      eventsAttended: 0,
      topType: null,
      firstEventPhotoUrl: null,
      programs: [],
    });
  });

  it('has no recap outside the Wrapped season', async () => {
    mockRpc({ data: null, error: null });
    await expect(getWrapped()).resolves.toBeNull();
  });

  it('passes database errors on', async () => {
    mockRpc({ data: null, error: new Error('boom') });
    await expect(getWrapped()).rejects.toThrow('boom');
  });
});

describe('getWrappedSeason', () => {
  afterEach(() => jest.clearAllMocks());

  it('reads the term in season', async () => {
    mockRpc({ data: { term_name: 'Fall 2026', closes_at: '2027-01-29T05:00:00Z' }, error: null });
    await expect(getWrappedSeason()).resolves.toEqual({
      termName: 'Fall 2026',
      closesAt: '2027-01-29T05:00:00Z',
    });
    expect(supabase.rpc).toHaveBeenCalledWith('get_wrapped_season');
  });

  it('is null outside the season', async () => {
    mockRpc({ data: null, error: null });
    await expect(getWrappedSeason()).resolves.toBeNull();
  });
});
