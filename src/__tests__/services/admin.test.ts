import { supabase } from '@/lib/supabase';
import {
  deleteEvent,
  saveEvent,
  searchMembers,
  setEventPhotoFolder,
  setProgramApplication,
  uploadEventFlyer,
} from '@/services/admin';
import type { EventDraft } from '@/types/admin';

jest.mock('@/lib/flyerImage', () => ({
  prepareFlyer: jest.fn().mockResolvedValue(new ArrayBuffer(8)),
}));

type Call = { table: string; method: string; args: unknown[] };

/**
 * A stand-in for supabase.from(): every builder method is recorded and
 * chainable, and awaiting (or .single()) yields `result(table, calls)`.
 */
function mockTables(result: (table: string, methods: string[]) => unknown) {
  const calls: Call[] = [];
  (supabase.from as jest.Mock) = jest.fn((table: string) => {
    const methods: string[] = [];
    const builder: any = new Proxy(
      {},
      {
        get(_, prop: string) {
          if (prop === 'then') {
            const value = result(table, methods);
            return (resolve: (v: unknown) => void) => resolve(value);
          }
          return (...args: unknown[]) => {
            methods.push(prop);
            calls.push({ table, method: prop, args });
            return prop === 'single' ? Promise.resolve(result(table, methods)) : builder;
          };
        },
      },
    );
    return builder;
  });
  return calls;
}

const draft: EventDraft = {
  title: ' GBM 5 ',
  type: 'gbm',
  startsAt: new Date('2026-12-01T23:00:00Z'),
  endsAt: new Date('2026-12-02T00:00:00Z'),
  signupClosesAt: new Date('2026-11-30T23:00:00Z'),
  locationName: 'Reitz',
  address: '',
  description: '',
  pointsValue: '2',
  checkinCode: '123456',
  flyerUrl: null,
  photoFolderUrl: '',
  links: [
    { id: 'keep', title: 'Slides', url: 'slides.com/x', isRsvp: false },
    { title: 'RSVP', url: 'https://forms.gle/new', isRsvp: true },
  ],
};

describe('admin service', () => {
  beforeEach(() => jest.clearAllMocks());

  it('creates an event, syncs its links and sets the RSVP link', async () => {
    const calls = mockTables((table, methods) => {
      if (table === 'events' && methods.includes('insert')) {
        return { data: { id: 'event-1' }, error: null };
      }
      if (table === 'event_links' && methods[0] === 'select') {
        return { data: [{ id: 'keep' }, { id: 'old' }], error: null };
      }
      if (table === 'event_links' && methods.includes('insert')) {
        return { data: { id: 'new-link' }, error: null };
      }
      return { data: null, error: null };
    });

    await expect(saveEvent(draft)).resolves.toBe('event-1');

    const insert = calls.find((c) => c.table === 'events' && c.method === 'insert');
    expect(insert?.args[0]).toEqual(
      expect.objectContaining({
        title: 'GBM 5',
        points_value: 2,
        address: null,
        signup_closes_at: '2026-11-30T23:00:00.000Z',
      }),
    );
    const linkInsert = calls.find((c) => c.table === 'event_links' && c.method === 'insert');
    expect(linkInsert?.args[0]).toEqual(
      expect.objectContaining({ title: 'RSVP', display_order: 1, event_id: 'event-1' }),
    );
    const linkUpdate = calls.find((c) => c.table === 'event_links' && c.method === 'update');
    expect(linkUpdate?.args[0]).toEqual(expect.objectContaining({ url: 'https://slides.com/x' }));
    const rsvp = calls.filter((c) => c.table === 'events' && c.method === 'update').at(-1);
    expect(rsvp?.args[0]).toEqual({ rsvp: 'new-link' });
    const removed = calls.find((c) => c.table === 'event_links' && c.method === 'in');
    expect(removed?.args).toEqual(['id', ['old']]);
  });

  it('explains why an event with check-ins cannot be deleted', async () => {
    mockTables(() => ({ data: null, error: { code: '23503', message: 'fk' } }));
    await expect(deleteEvent('event-1')).rejects.toThrow(/already checked in/);
  });

  it('only searches members with a usable query', async () => {
    const calls = mockTables(() => ({ data: [], error: null }));
    await expect(searchMembers(' a ')).resolves.toEqual([]);
    expect(supabase.from).not.toHaveBeenCalled();

    await searchMembers('alice, (x)');
    const filter = calls.find((c) => c.method === 'or');
    expect(filter?.args[0]).not.toMatch(/[,(]x/);
    expect(filter?.args[0]).toContain('full_name.ilike.%alice');
  });
});

describe('uploadEventFlyer when images live on UploadThing', () => {
  const previous = process.env.EXPO_PUBLIC_IMAGES_URL;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_IMAGES_URL = 'https://app123.ufs.sh/f';
  });
  afterEach(() => {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_IMAGES_URL;
    else process.env.EXPO_PUBLIC_IMAGES_URL = previous;
  });

  it('sends the flyer to the officer-only function and saves its address on the event', async () => {
    (supabase.functions.invoke as jest.Mock).mockResolvedValue({
      data: { url: 'https://app123.ufs.sh/f/event-flyers_e1_1.webp' },
      error: null,
    });
    const calls = mockTables(() => ({ error: null }));

    const url = await uploadEventFlyer('e1', { uri: 'file://flyer.jpg', width: 2000 });

    expect(supabase.functions.invoke).toHaveBeenCalledWith('flyer-upload', {
      body: expect.any(ArrayBuffer),
      headers: { 'Content-Type': 'image/webp', 'x-event-id': 'e1' },
    });
    expect(url).toBe('https://app123.ufs.sh/f/event-flyers_e1_1.webp');
    expect(calls).toContainEqual(
      expect.objectContaining({ table: 'events', method: 'update', args: [{ flyer_url: url }] }),
    );
  });

  it('does not save a flyer that failed to upload', async () => {
    (supabase.functions.invoke as jest.Mock).mockResolvedValue({
      data: null,
      error: new Error('Only officers can upload flyers.'),
    });
    const calls = mockTables(() => ({ error: null }));

    await expect(uploadEventFlyer('e1', { uri: 'file://f.jpg', width: 800 })).rejects.toThrow(
      /officers/,
    );
    expect(calls.some((call) => call.method === 'update')).toBe(false);
  });
});

describe('setProgramApplication', () => {
  it('saves a full link and the window, and clears with nulls', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: null, error: null });

    await setProgramApplication('interns', {
      url: ' forms.gle/apply ',
      opensAt: new Date('2026-12-01T00:00:00Z'),
      closesAt: null,
    });
    expect(supabase.rpc).toHaveBeenCalledWith('set_program_application', {
      p_program_id: 'interns',
      p_application_url: 'https://forms.gle/apply',
      p_opens_at: '2026-12-01T00:00:00.000Z',
      p_closes_at: null,
    });

    await setProgramApplication('interns', { url: '', opensAt: null, closesAt: null });
    expect(supabase.rpc).toHaveBeenLastCalledWith('set_program_application', {
      p_program_id: 'interns',
      p_application_url: '',
      p_opens_at: null,
      p_closes_at: null,
    });
  });

  it('passes on what the database refuses', async () => {
    (supabase.rpc as jest.Mock).mockResolvedValue({
      data: null,
      error: new Error('Officers only'),
    });
    await expect(
      setProgramApplication('interns', { url: '', opensAt: null, closesAt: null }),
    ).rejects.toThrow('Officers only');
  });
});

describe('setEventPhotoFolder', () => {
  const linked = {
    id: 'src-1',
    url: 'https://nas.example/s/abc?dir=/Fall 2026/GBM 4',
    status: 'synced' as const,
    last_result: '6 new photos in 1 event',
    last_synced_at: '2026-11-30T22:58:00Z',
  };

  it('leaves an unchanged link alone', async () => {
    const calls = mockTables(() => ({ data: null, error: null }));
    await expect(setEventPhotoFolder('e1', ` ${linked.url} `, linked)).resolves.toBe(linked);
    expect(calls).toHaveLength(0);
  });

  it('replaces a changed link and ties the new folder to the event', async () => {
    const calls = mockTables((_, methods) =>
      methods.includes('insert')
        ? { data: { ...linked, id: 'src-2' }, error: null }
        : { error: null },
    );
    await setEventPhotoFolder('e1', 'nas.example/s/xyz', linked);

    expect(calls).toContainEqual(expect.objectContaining({ method: 'delete' }));
    expect(calls).toContainEqual(
      expect.objectContaining({
        method: 'insert',
        args: [{ url: 'https://nas.example/s/xyz', event_id: 'e1' }],
      }),
    );
  });

  it('unlinks the folder when the link is cleared', async () => {
    const calls = mockTables(() => ({ error: null }));
    await expect(setEventPhotoFolder('e1', '', linked)).resolves.toBeNull();
    expect(calls.some((call) => call.method === 'insert')).toBe(false);
    expect(calls).toContainEqual(expect.objectContaining({ method: 'eq', args: ['id', 'src-1'] }));
  });

  it('explains a folder already linked to another event', async () => {
    mockTables(() => ({ data: null, error: { code: '23505', message: 'dup' } }));
    await expect(setEventPhotoFolder('e1', 'https://nas.example/s/abc', null)).rejects.toThrow(
      /already linked/,
    );
  });
});
