import {
  davUrl,
  findEventFolders,
  isPhoto,
  matchFolder,
  parseCliArgs,
  parseDavListing,
  parseFolderName,
  parseShareUrl,
  pickPhotos,
  type ShareEntry,
} from '../../../scripts/sync-event-photos.ts';

const HOSTS = ['files.example'];
const share = { host: 'files.example', token: 'abc123', dir: 'Fall 2026' };

const events = [
  { id: 'gbm4', title: 'SASE GBM 4', starts_at: '2026-11-18T23:30:00Z' },
  { id: 'symposium', title: 'SASE Research & Poster Symposium', starts_at: '2026-11-19T22:00:00Z' },
  { id: 'gimbap', title: 'Gimbap Making Workshop', starts_at: '2026-11-12T23:00:00Z' },
  { id: 'social', title: 'Game Night', starts_at: '2026-11-12T20:00:00Z' },
];

const entry = (path: string, isFolder = false): ShareEntry => ({
  path,
  name: path.split('/').pop()!,
  isFolder,
  size: 1,
});

describe('event photo sync', () => {
  it('reads page and WebDAV share links', () => {
    expect(parseShareUrl('https://files.example/s/abc123?dir=/Fall%202026', HOSTS)).toEqual(share);
    expect(
      parseShareUrl(
        'https://files.example/public.php/dav/files/abc123/Fall%202026/?accept=zip',
        HOSTS,
      ),
    ).toEqual(share);
    expect(parseShareUrl('https://files.example/s/abc123', HOSTS)?.dir).toBe('');
  });

  it('refuses links to other servers, other pages, and path tricks', () => {
    expect(parseShareUrl('https://elsewhere.example/s/abc123', HOSTS)).toBeNull();
    expect(parseShareUrl('http://files.example/s/abc123', HOSTS)).toBeNull();
    expect(parseShareUrl('https://files.example/settings/admin', HOSTS)).toBeNull();
    expect(parseShareUrl('not a link', HOSTS)).toBeNull();
    expect(parseShareUrl('https://files.example/s/abc123?dir=/../../etc', HOSTS)?.dir).toBe('etc');
  });

  it('builds encoded WebDAV addresses', () => {
    expect(davUrl(share, 'Fall 2026/10-9-2026 M&M Picnic/IMG 1.JPG')).toBe(
      'https://files.example/public.php/dav/files/abc123/Fall%202026/10-9-2026%20M%26M%20Picnic/IMG%201.JPG',
    );
  });

  it('lists a folder from a WebDAV response without the folder itself', () => {
    const xml = `
      <d:response><d:href>/public.php/dav/files/abc123/Fall%202026/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>
      <d:response><d:href>/public.php/dav/files/abc123/Fall%202026/11-18-2026%20GBM%204/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop></d:propstat></d:response>
      <d:response><d:href>/public.php/dav/files/abc123/Fall%202026/cover.JPG</d:href><d:propstat><d:prop><d:getcontentlength>2048</d:getcontentlength></d:prop></d:propstat></d:response>`;
    expect(parseDavListing(xml, share, 'Fall 2026')).toEqual([
      { path: 'Fall 2026/11-18-2026 GBM 4', name: '11-18-2026 GBM 4', isFolder: true, size: 0 },
      { path: 'Fall 2026/cover.JPG', name: 'cover.JPG', isFolder: false, size: 2048 },
    ]);
  });

  it('reads the date and name out of dated folder names only', () => {
    expect(parseFolderName('11-18-2026 GBM 4')).toEqual({
      date: new Date('2026-11-18T17:00:00Z'),
      title: 'GBM 4',
    });
    expect(parseFolderName('9-2021')).toBeNull();
    expect(parseFolderName('2019')).toBeNull();
  });

  it('matches folders to the event held that day', () => {
    expect(matchFolder('11-18-2026 GBM 4', events)).toBe('gbm4');
    expect(matchFolder('11-19-2026 Poster Symposium', events)).toBe('symposium');
    // Two events that day: the name decides.
    expect(matchFolder('11-12-2026 Interns Gimbap Workshop', events)).toBe('gimbap');
    // Nothing that day, and month folders have no date at all.
    expect(matchFolder('8-21-2026 AASA Tabling', events)).toBeNull();
    expect(matchFolder('10-2021', events)).toBeNull();
  });

  it('matches an activity folder to the event it was part of', () => {
    const day = [
      {
        id: 'volleyball',
        title: 'Volleyball Workshop & Tourney',
        starts_at: '2026-11-13T19:30:00Z',
      },
      { id: 'blood', title: 'SASE Blood Drive', starts_at: '2026-11-13T22:00:00Z' },
    ];
    expect(matchFolder('11-13-2026 Interns Card-Making Service', day)).toBe('blood');
  });

  it('finds event folders anywhere below a link to the top of the share', async () => {
    const tree: Record<string, ShareEntry[]> = {
      '': [entry('Fall 2026', true), entry('2021', true), entry('notes.txt')],
      'Fall 2026': [
        entry('Fall 2026/11-18-2026 GBM 4', true),
        entry('Fall 2026/8-21-2026 AASA Tabling', true),
      ],
      '2021': [entry('2021/10-2021', true)],
      '2021/10-2021': [],
    };
    const found = await findEventFolders(share, '', events, async (_share, dir) => tree[dir] ?? []);
    expect(found.targets).toEqual([{ eventId: 'gbm4', dir: 'Fall 2026/11-18-2026 GBM 4' }]);
    expect(found.unmatched).toEqual(['8-21-2026 AASA Tabling']);
  });

  it('never matches a numbered event to a different number', () => {
    const gbm3 = [{ id: 'gbm3', title: 'SASE GBM 3', starts_at: '2026-11-18T23:30:00Z' }];
    expect(matchFolder('11-18-2026 GBM 4', gbm3)).toBeNull();
  });

  it('imports photos only, spread across the folder up to the limit', () => {
    expect(isPhoto(entry('a/IMG_1.JPG'))).toBe(true);
    expect(isPhoto(entry('a/clip.MOV'))).toBe(false);
    expect(isPhoto(entry('a/IMG_2.HEIC'))).toBe(false);
    expect(isPhoto(entry('a/videos', true))).toBe(false);

    const photos = Array.from({ length: 10 }, (_, i) => entry(`a/IMG_${i + 1}.JPG`));
    expect(pickPhotos(photos, 5).map((photo) => photo.name)).toEqual([
      'IMG_1.JPG',
      'IMG_3.JPG',
      'IMG_5.JPG',
      'IMG_7.JPG',
      'IMG_9.JPG',
    ]);
    expect(pickPhotos(photos.slice(0, 2), 5)).toHaveLength(2);
  });

  it('requires the trusted file servers to be named', () => {
    const saved = process.env.PHOTO_SHARE_HOSTS;
    delete process.env.PHOTO_SHARE_HOSTS;
    expect(() => parseCliArgs([])).toThrow(/--hosts/);
    expect(parseCliArgs(['--hosts=files.example', '--dry-run', '--limit=12'])).toEqual({
      hosts: ['files.example'],
      limit: 12,
      dryRun: true,
      watch: false,
    });
    if (saved !== undefined) process.env.PHOTO_SHARE_HOSTS = saved;
  });
});
