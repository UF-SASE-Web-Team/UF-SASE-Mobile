import { getResourceIconSource, resolveAssetUrl, RESOURCE_ICONS } from '@/lib/assets';
import { listAllFiles, rewriteAssetUrl } from '../../../scripts/move-images-to-uploadthing.ts';
import {
  appIdFromToken,
  createImageStore,
  imageId,
  imageUrl,
  readUploadThingToken,
} from '../../../scripts/lib/image-store.ts';

const SUPABASE = 'https://abc.supabase.co';
const token = Buffer.from(
  JSON.stringify({ apiKey: 'sk_test', appId: 'app123', regions: ['sea1'] }),
).toString('base64');

describe('moving images to UploadThing', () => {
  it('points Supabase public-assets URLs at UploadThing and leaves everything else alone', () => {
    expect(
      rewriteAssetUrl(
        `${SUPABASE}/storage/v1/object/public/public-assets/event-flyers/e/1.webp`,
        SUPABASE,
        'app123',
      ),
    ).toBe('https://app123.ufs.sh/f/event-flyers_e_1.webp');
    expect(rewriteAssetUrl('https://other.example/a.png', SUPABASE, 'app123')).toBeNull();
    expect(rewriteAssetUrl('programs/interns.webp', SUPABASE, 'app123')).toBeNull();
    // Another bucket on the same project isn't moved.
    expect(
      rewriteAssetUrl(`${SUPABASE}/storage/v1/object/public/avatars/a.png`, SUPABASE, 'app123'),
    ).toBeNull();
  });

  it('turns resource icon URLs into paths, so app builds keep using their bundled icons', () => {
    const stored = rewriteAssetUrl(
      `${SUPABASE}/storage/v1/object/public/public-assets/resources/linktree.webp`,
      SUPABASE,
      'app123',
      'path',
    );
    expect(stored).toBe('resources/linktree.webp');
    expect(getResourceIconSource(stored)).toBe(RESOURCE_ICONS.linktree);
  });

  it('lists every file in the bucket, walking into folders', async () => {
    const tree: Record<
      string,
      { name: string; id: string | null; metadata: Record<string, unknown> | null }[]
    > = {
      '': [
        { name: 'event-photos', id: null, metadata: null },
        { name: 'logo.png', id: '1', metadata: { mimetype: 'image/png' } },
      ],
      'event-photos': [{ name: 'e1', id: null, metadata: null }],
      'event-photos/e1': [{ name: 'a.webp', id: '2', metadata: { mimetype: 'image/webp' } }],
    };
    const supabase = {
      storage: {
        from: () => ({
          list: async (prefix: string) => ({ data: tree[prefix] ?? [], error: null }),
        }),
      },
    };

    await expect(listAllFiles(supabase)).resolves.toEqual([
      { key: 'event-photos/e1/a.webp', contentType: 'image/webp' },
      { key: 'logo.png', contentType: 'image/png' },
    ]);
  });
});

describe('UploadThing image store', () => {
  it('names files the same way the app builds their links', () => {
    const previous = process.env.EXPO_PUBLIC_IMAGES_URL;
    process.env.EXPO_PUBLIC_IMAGES_URL = 'https://app123.ufs.sh/f';
    try {
      const path = 'event-photos/0c1d/abc.thumb.webp';
      expect(imageId(path)).toBe('event-photos_0c1d_abc.thumb.webp');
      expect(resolveAssetUrl(path)).toBe(imageUrl('app123', path));
    } finally {
      if (previous === undefined) delete process.env.EXPO_PUBLIC_IMAGES_URL;
      else process.env.EXPO_PUBLIC_IMAGES_URL = previous;
    }
  });

  it('reads the app id from the token', () => {
    expect(appIdFromToken(token)).toBe('app123');
    expect(() => appIdFromToken(Buffer.from('{}').toString('base64'))).toThrow(/not a valid/);
    expect(readUploadThingToken({ UPLOADTHING_TOKEN: ` ${token} ` })).toBe(token);
    expect(readUploadThingToken({})).toBeNull();
  });

  it('uploads new files under their path name and keeps ones already there', async () => {
    const uploader = { uploadFiles: jest.fn().mockResolvedValue({ data: {}, error: null }) };
    const present = new Set(['https://app123.ufs.sh/f/event-photos_e_old.webp']);
    const fetcher = jest.fn(async (url: string) => ({
      ok: present.has(url),
    })) as unknown as typeof fetch;
    const store = createImageStore(token, { uploader: uploader as never, fetcher });

    await store.put('event-photos/e/old.webp', new Uint8Array([1]), 'image/webp');
    expect(uploader.uploadFiles).not.toHaveBeenCalled();

    await store.put('event-photos/e/new.webp', new Uint8Array([1, 2]), 'image/webp');
    const file = uploader.uploadFiles.mock.calls[0][0];
    expect(file.customId).toBe('event-photos_e_new.webp');
    expect(file.name).toBe('event-photos_e_new.webp');
    expect(file.type).toBe('image/webp');
  });

  it('reports a failed upload', async () => {
    const uploader = {
      uploadFiles: jest.fn().mockResolvedValue({ data: null, error: { message: 'quota' } }),
    };
    const fetcher = jest.fn(async () => ({ ok: false })) as unknown as typeof fetch;
    const store = createImageStore(token, { uploader: uploader as never, fetcher });

    await expect(store.put('a/b.webp', new Uint8Array([1]), 'image/webp')).rejects.toThrow(/quota/);
  });
});
