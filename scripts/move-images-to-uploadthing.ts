/// <reference types="node" />

// Moves the app's images from Supabase storage to UploadThing, once.
//
// 1. Copies every file in the `public-assets` bucket to UploadThing, named by
//    its path (files already there are skipped, so it is safe to run again).
// 2. Points columns that store full Supabase image URLs (event flyers, program
//    and resource images) at the UploadThing copies.
//
// Gallery photos store bucket paths, so they move over by themselves once the
// app is built with EXPO_PUBLIC_IMAGES_URL.
//
//   node scripts/move-images-to-uploadthing.ts --dry-run   # count what would move
//   node scripts/move-images-to-uploadthing.ts
//
// Requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the project to move,
// and UPLOADTHING_TOKEN (read from .env when not set).

import { createImageStore, imageUrl, readUploadThingToken } from './lib/image-store.ts';

const BUCKET = 'public-assets';
const PAGE = 1000;

/**
 * Columns that hold full image URLs rather than bucket paths. Flyers and program
 * images get the UploadThing URL. Resource icons ship inside the app and are
 * picked by their `resources/<name>.webp` path, so they become that path:
 * every app build then keeps using its bundled copy.
 */
export const URL_COLUMNS = [
  { table: 'events', column: 'flyer_url', to: 'url' },
  { table: 'programs', column: 'image_url', to: 'url' },
  { table: 'resources', column: 'image_url', to: 'path' },
] as const;

/**
 * The UploadThing address for a Supabase public-assets URL, or null for
 * anything else (another host, a bucket path, an external link), which is left alone.
 */
export function rewriteAssetUrl(
  url: string,
  supabaseUrl: string,
  appId: string,
  to: 'url' | 'path' = 'url',
): string | null {
  const prefix = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${BUCKET}/`;
  if (!url.startsWith(prefix)) return null;
  const key = decodeURIComponent(url.slice(prefix.length).split(/[?#]/)[0]);
  if (!key) return null;
  return to === 'path' ? key : imageUrl(appId, key);
}

type StorageEntry = { name: string; id: string | null; metadata: Record<string, unknown> | null };
type StorageClient = {
  storage: {
    from(bucket: string): {
      list(
        prefix: string,
        options: { limit: number; offset: number },
      ): Promise<{ data: StorageEntry[] | null; error: Error | null }>;
    };
  };
};

/** Every file in the bucket, with its content type, walking into folders. */
export async function listAllFiles(
  supabase: StorageClient,
  prefix = '',
): Promise<{ key: string; contentType: string }[]> {
  const files: { key: string; contentType: string }[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase.storage
      .from(BUCKET)
      .list(prefix, { limit: PAGE, offset });
    if (error) throw error;
    for (const entry of data ?? []) {
      const key = prefix ? `${prefix}/${entry.name}` : entry.name;
      // Folders come back without an id.
      if (entry.id === null) {
        files.push(...(await listAllFiles(supabase, key)));
      } else {
        const mimetype = entry.metadata?.mimetype;
        files.push({
          key,
          contentType: typeof mimetype === 'string' ? mimetype : 'application/octet-stream',
        });
      }
    }
    if ((data ?? []).length < PAGE) return files;
  }
}

export async function runMoveCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const dryRun = argv.includes('--dry-run');
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = readUploadThingToken();
  if (!supabaseUrl || !serviceKey)
    throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  if (!token) throw new Error('Set UPLOADTHING_TOKEN (or add it to .env).');

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const images = createImageStore(token);

  console.log(`From: ${supabaseUrl} (${BUCKET})`);
  console.log(`To:   https://${images.appId}.ufs.sh/f`);

  const files = await listAllFiles(supabase as unknown as StorageClient);
  let copied = 0;
  let skipped = 0;
  for (const file of files) {
    if (await images.exists(file.key)) {
      skipped++;
      continue;
    }
    if (!dryRun) {
      const { data, error } = await supabase.storage.from(BUCKET).download(file.key);
      if (error || !data) throw error ?? new Error(`Could not download ${file.key}.`);
      await images.put(file.key, new Uint8Array(await data.arrayBuffer()), file.contentType);
    }
    copied++;
  }
  console.log(
    `Files: ${copied} ${dryRun ? 'to copy' : 'copied'}, ${skipped} already on UploadThing.`,
  );

  // Point full URLs at UploadThing only after every file is there, so nothing breaks midway.
  for (const { table, column, to } of URL_COLUMNS) {
    const { data, error } = await supabase
      .from(table)
      .select(`id, ${column}`)
      .like(column, `${supabaseUrl}/storage/v1/object/public/${BUCKET}/%`);
    if (error) throw error;
    const rows = (data ?? []) as unknown as Record<string, string>[];
    for (const row of rows) {
      const next = rewriteAssetUrl(row[column], supabaseUrl, images.appId, to);
      if (!next || dryRun) continue;
      const update = await supabase
        .from(table)
        .update({ [column]: next })
        .eq('id', row.id);
      if (update.error) throw update.error;
    }
    console.log(
      `${table}.${column}: ${rows.length} ${dryRun ? 'to point' : 'pointed'} at UploadThing.`,
    );
  }
  if (dryRun) console.log('Dry run: nothing was changed.');
}

const isMain = Boolean(process.argv[1] && process.argv[1].includes('move-images-to-uploadthing'));
if (isMain) {
  runMoveCli().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
