import { photoFolderStatus } from '@/lib/photoFolderStatus';

describe('photoFolderStatus', () => {
  const folder = {
    id: 'src-1',
    url: 'https://nas.example/s/abc',
    last_synced_at: '2026-11-30T22:58:00Z',
  };

  it('says nothing when no folder is linked', () => {
    expect(photoFolderStatus(null)).toBeNull();
  });

  it('tells officers a new folder is waiting for the import', () => {
    expect(
      photoFolderStatus({ ...folder, status: 'pending', last_result: null, last_synced_at: null }),
    ).toEqual({ text: expect.stringMatching(/^Waiting/), failed: false });
  });

  it('reports what the last import did, and flags failures', () => {
    expect(
      photoFolderStatus({ ...folder, status: 'synced', last_result: '6 new photos in 1 event' }),
    ).toEqual({ text: expect.stringContaining('6 new photos'), failed: false });
    expect(
      photoFolderStatus({
        ...folder,
        status: 'failed',
        last_result: 'Could not open the folder (404).',
      }),
    ).toEqual({ text: expect.stringContaining('404'), failed: true });
  });
});
