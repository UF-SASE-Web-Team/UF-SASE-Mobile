/// <reference types="node" />

// Imports event photos from the folder links officers add in Officer Tools.
//
// Each link is a public share of a photo folder (Nextcloud-style, e.g.
// https://files.example/s/<token>?dir=/Fall 2026). The linked folder, or each
// folder inside it, is matched to an event by its name ("11-18-2026 GBM 4").
// New photos are shrunk to WebP (plus a small thumbnail) and uploaded under
// event-photos/: to UploadThing when UPLOADTHING_TOKEN is set (free downloads),
// otherwise to Supabase's public-assets bucket. The database stores the path
// either way.
//
// Run this on a machine that can reach the file server:
//
//   node scripts/sync-event-photos.ts --hosts=files.example           # once
//   node scripts/sync-event-photos.ts --hosts=files.example --watch   # every 5 min
//   node scripts/sync-event-photos.ts --hosts=files.example --dry-run # match only
//
// Requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and `cwebp` (brew install webp).
// For UploadThing: UPLOADTHING_TOKEN.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { matchByDateAndTitle, type EventCandidate } from './lib/match-event.ts';
import { createImageStore, readUploadThingToken, type ImageStore } from './lib/image-store.ts';
import { optimizeImage } from './optimize-image.ts';
import { zonedTimeToUtc } from './import-form-checkins.ts';

export const DEFAULT_PHOTO_LIMIT = 30;
const WATCH_INTERVAL_MS = 5 * 60 * 1000;
const PHOTO_WIDTH = 1280;
const PHOTO_QUALITY = 75;
/** Thumbnails fill a ~110 pt square on a 3× screen. */
const THUMB_WIDTH = 360;
const THUMB_QUALITY = 65;
/**
 * Photo files never change once uploaded (the name comes from the source
 * path), so phones and the CDN may keep them for a year instead of re-fetching.
 */
const CACHE_SECONDS = String(365 * 24 * 60 * 60);
const STORAGE_BUCKET = 'public-assets';
const STORAGE_FOLDER = 'event-photos';
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ShareFolder {
  host: string;
  token: string;
  /** Folder path inside the share, without leading or trailing slashes. */
  dir: string;
}

export interface ShareEntry {
  /** Path inside the share, without a leading slash. */
  path: string;
  name: string;
  isFolder: boolean;
  size: number;
}

/**
 * Reads a share link. Accepts the page link (`/s/<token>?dir=/Fall 2026`) and
 * the WebDAV link (`/public.php/dav/files/<token>/Fall 2026`). Returns null for
 * anything else, or for a host that is not on the allow list: the worker only
 * ever contacts servers named when it was started.
 */
export function parseShareUrl(url: string, allowedHosts: string[]): ShareFolder | null {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (!allowedHosts.map((host) => host.toLowerCase()).includes(parsed.hostname.toLowerCase())) {
    return null;
  }

  const clean = (dir: string) =>
    dir
      .split('/')
      .filter((part) => part && part !== '.' && part !== '..')
      .join('/');

  const page = parsed.pathname.match(/^\/(?:index\.php\/)?s\/([A-Za-z0-9]+)\/?$/);
  if (page) {
    return { host: parsed.host, token: page[1], dir: clean(parsed.searchParams.get('dir') ?? '') };
  }
  const dav = parsed.pathname.match(/^\/public\.php\/dav\/files\/([A-Za-z0-9]+)(\/.*)?$/);
  if (dav) {
    return { host: parsed.host, token: dav[1], dir: clean(decodeURIComponent(dav[2] ?? '')) };
  }
  return null;
}

export function davUrl(share: ShareFolder, filePath: string = share.dir): string {
  const encoded = filePath.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  return `https://${share.host}/public.php/dav/files/${share.token}/${encoded}`;
}

/** Pulls the entries out of a WebDAV PROPFIND response, leaving out the folder itself. */
export function parseDavListing(xml: string, share: ShareFolder, dir: string): ShareEntry[] {
  const prefix = `/public.php/dav/files/${share.token}/`;
  const entries: ShareEntry[] = [];
  for (const [, response] of xml.matchAll(/<d:response>([\s\S]*?)<\/d:response>/g)) {
    const href = response.match(/<d:href>([^<]+)<\/d:href>/)?.[1];
    if (!href || !href.includes(prefix)) continue;
    const raw = href.slice(href.indexOf(prefix) + prefix.length);
    const isFolder = raw.endsWith('/') || /<d:collection\s*\/>/.test(response);
    const entryPath = decodeURIComponent(raw).replace(/\/+$/, '');
    if (!entryPath || entryPath === dir) continue;
    entries.push({
      path: entryPath,
      name: entryPath.split('/').pop() ?? entryPath,
      isFolder,
      size: Number(response.match(/<d:getcontentlength>(\d+)</)?.[1] ?? 0),
    });
  }
  return entries;
}

/**
 * Splits a folder name such as `11-18-2026 GBM 4` into its date (noon, UF local
 * time) and event name. Returns null for folders that are not named that way.
 */
export function parseFolderName(name: string): { date: Date; title: string } | null {
  const match = name.trim().match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{4})\s+(.+)$/);
  if (!match) return null;
  const [, month, day, year, title] = match;
  if (+month < 1 || +month > 12 || +day < 1 || +day > 31) return null;
  return { date: zonedTimeToUtc(+year, +month, +day, 12, 0, 0), title: title.trim() };
}

/**
 * Folders named after an activity instead of its event. The interns' card-making
 * was the arts-and-crafts social before the Blood Drive.
 */
export const FOLDER_EVENT_TITLES: Record<string, string> = {
  'Interns Card-Making Service': 'SASE Blood Drive',
};

/** The event a dated folder belongs to: one held that day, settled by name if several. */
export function matchFolder(name: string, events: EventCandidate[]): string | null {
  const folder = parseFolderName(name);
  if (!folder) return null;
  const title = FOLDER_EVENT_TITLES[folder.title] ?? folder.title;
  return matchByDateAndTitle(title, folder.date, events, DAY_MS / 2);
}

export function isPhoto(entry: ShareEntry): boolean {
  return !entry.isFolder && IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase());
}

/**
 * Picks which photos to import: spread evenly across the folder (sorted by
 * name, which is shooting order for camera files) so a 200-photo event is not
 * represented by its first 30 frames.
 */
export function pickPhotos(photos: ShareEntry[], limit: number): ShareEntry[] {
  const sorted = [...photos].sort((a, b) => a.path.localeCompare(b.path, 'en', { numeric: true }));
  if (sorted.length <= limit) return sorted;
  return Array.from({ length: limit }, (_, i) => sorted[Math.floor((i * sorted.length) / limit)]);
}

export interface SyncOptions {
  hosts: string[];
  limit: number;
  dryRun: boolean;
  watch: boolean;
}

export function parseCliArgs(argv: string[]): SyncOptions {
  const value = (flag: string) =>
    argv.find((arg) => arg.startsWith(`${flag}=`))?.slice(flag.length + 1);
  const limit = Number(value('--limit') ?? DEFAULT_PHOTO_LIMIT);
  if (!Number.isInteger(limit) || limit <= 0) throw new Error('--limit must be a positive number.');
  const hostList: string = value('--hosts') ?? process.env.PHOTO_SHARE_HOSTS ?? '';
  const hosts = hostList
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
  if (hosts.length === 0) {
    throw new Error(
      'Name the file servers to trust: --hosts=files.example (or PHOTO_SHARE_HOSTS).',
    );
  }
  return { hosts, limit, dryRun: argv.includes('--dry-run'), watch: argv.includes('--watch') };
}

async function listFolder(share: ShareFolder, dir: string): Promise<ShareEntry[]> {
  const response = await fetch(davUrl(share, dir) + '/', {
    method: 'PROPFIND',
    headers: { Depth: '1' },
  });
  if (!response.ok) throw new Error(`Could not open the folder (${response.status}).`);
  return parseDavListing(await response.text(), share, dir);
}

/** Photos in a folder and in the folders directly inside it (e.g. one per photographer). */
async function listPhotos(share: ShareFolder, dir: string): Promise<ShareEntry[]> {
  const entries = await listFolder(share, dir);
  const nested = await Promise.all(
    entries.filter((entry) => entry.isFolder).map((entry) => listFolder(share, entry.path)),
  );
  return [...entries, ...nested.flat()].filter(isPhoto);
}

type Supabase = Awaited<ReturnType<typeof createSupabase>>;

async function createSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  const { createClient } = await import('@supabase/supabase-js');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function importFolder(
  supabase: Supabase,
  share: ShareFolder,
  sourceId: string,
  eventId: string,
  dir: string,
  options: SyncOptions,
  images: ImageStore | null,
): Promise<number> {
  const picked = pickPhotos(await listPhotos(share, dir), options.limit);
  const { data: existing, error } = await supabase
    .from('event_photos')
    .select('id, source_path, thumb_path')
    .eq('event_id', eventId);
  if (error) throw error;
  const have = new Set((existing ?? []).map((row) => row.source_path));
  // A gallery never grows past the limit, even as the folder does.
  const room = Math.max(options.limit - have.size, 0);
  const fresh = picked.filter((photo) => !have.has(photo.path)).slice(0, room);
  // Photos imported before thumbnails existed get one now.
  const thumbless = (existing ?? []).filter((row) => !row.thumb_path);
  if (options.dryRun) return fresh.length;

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sase-photos-'));
  const store = async (storagePath: string, file: string) => {
    if (images) {
      await images.put(storagePath, fs.readFileSync(file), 'image/webp');
      return;
    }
    const upload = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(storagePath, fs.readFileSync(file), {
        contentType: 'image/webp',
        cacheControl: CACHE_SECONDS,
        upsert: true,
      });
    if (upload.error) throw upload.error;
  };
  /** Downloads one original and stores its full and thumbnail copies. */
  const convert = async (sourcePath: string, withFull: boolean) => {
    const original = path.join(workDir, `original${path.extname(sourcePath).toLowerCase()}`);
    const download = await fetch(davUrl(share, sourcePath));
    if (!download.ok) return null;
    fs.writeFileSync(original, Buffer.from(await download.arrayBuffer()));

    const name = createHash('sha1').update(sourcePath).digest('hex').slice(0, 16);
    const storagePath = `${STORAGE_FOLDER}/${eventId}/${name}.webp`;
    const thumbPath = `${STORAGE_FOLDER}/${eventId}/${name}.thumb.webp`;
    if (withFull) {
      const full = path.join(workDir, 'photo.webp');
      optimizeImage({ input: original, output: full, width: PHOTO_WIDTH, quality: PHOTO_QUALITY });
      await store(storagePath, full);
    }
    const thumb = path.join(workDir, 'thumb.webp');
    optimizeImage({ input: original, output: thumb, width: THUMB_WIDTH, quality: THUMB_QUALITY });
    await store(thumbPath, thumb);
    return { storagePath, thumbPath };
  };

  let added = 0;
  try {
    for (const photo of fresh) {
      const stored = await convert(photo.path, true);
      if (!stored) continue;
      const insert = await supabase.from('event_photos').insert({
        event_id: eventId,
        source_id: sourceId,
        source_path: photo.path,
        storage_path: stored.storagePath,
        thumb_path: stored.thumbPath,
        display_order: have.size + added,
      });
      if (insert.error) throw insert.error;
      added++;
    }
    for (const row of thumbless) {
      const stored = await convert(row.source_path, false);
      if (!stored) continue;
      const update = await supabase
        .from('event_photos')
        .update({ thumb_path: stored.thumbPath })
        .eq('id', row.id);
      if (update.error) throw update.error;
    }
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
  return added;
}

/** Syncs every folder link once. Returns one summary line per link. */
/** How far below the linked folder to look for dated event folders. */
const MAX_FOLDER_DEPTH = 3;

export interface EventFolders {
  targets: { eventId: string; dir: string }[];
  /** Dated folders with no event that day. */
  unmatched: string[];
}

/**
 * Walks down from a folder to its dated event folders ("11-18-2026 GBM 4").
 * Undated folders ("Fall 2026", "2021") are opened and searched in turn, so
 * one link to the top of the share covers every semester.
 */
export async function findEventFolders(
  share: ShareFolder,
  dir: string,
  events: EventCandidate[],
  list: (share: ShareFolder, dir: string) => Promise<ShareEntry[]> = listFolder,
  depth = 0,
): Promise<EventFolders> {
  const found: EventFolders = { targets: [], unmatched: [] };
  for (const entry of await list(share, dir)) {
    if (!entry.isFolder) continue;
    if (parseFolderName(entry.name)) {
      const eventId = matchFolder(entry.name, events);
      if (eventId) found.targets.push({ eventId, dir: entry.path });
      else found.unmatched.push(entry.name);
    } else if (depth + 1 < MAX_FOLDER_DEPTH) {
      const inner = await findEventFolders(share, entry.path, events, list, depth + 1);
      found.targets.push(...inner.targets);
      found.unmatched.push(...inner.unmatched);
    }
  }
  return found;
}

export async function syncOnce(options: SyncOptions): Promise<string[]> {
  const supabase = await createSupabase();
  const token = readUploadThingToken();
  const images = token ? createImageStore(token) : null;
  const [{ data: sources, error: sourcesError }, { data: events, error: eventsError }] =
    await Promise.all([
      supabase.from('photo_sources').select('id, url, event_id').order('created_at'),
      supabase.from('events').select('id, title, starts_at'),
    ]);
  if (sourcesError) throw sourcesError;
  if (eventsError) throw eventsError;

  const lines: string[] = [];
  for (const source of sources ?? []) {
    let status: 'synced' | 'failed' = 'synced';
    let result: string;
    try {
      const share = parseShareUrl(source.url, options.hosts);
      if (!share) throw new Error('Not a share link from a trusted file server.');

      // One folder for one event, or any folder above dated event folders
      // (the whole share, a semester, ...).
      const ownName = share.dir.split('/').pop() ?? '';
      const ownEvent = source.event_id ?? matchFolder(ownName, events ?? []);
      const { targets, unmatched } = ownEvent
        ? { targets: [{ eventId: ownEvent, dir: share.dir }], unmatched: [] }
        : await findEventFolders(share, share.dir, events ?? []);

      let added = 0;
      for (const target of targets) {
        added += await importFolder(
          supabase,
          share,
          source.id,
          target.eventId,
          target.dir,
          options,
          images,
        );
      }
      result =
        `${added} new photo${added === 1 ? '' : 's'} in ${targets.length} event` +
        `${targets.length === 1 ? '' : 's'}` +
        (unmatched.length > 0 ? `; no event found for: ${unmatched.join(', ')}` : '');
    } catch (cause) {
      status = 'failed';
      result = cause instanceof Error ? cause.message : String(cause);
    }

    lines.push(`${status}: ${result}`);
    if (!options.dryRun) {
      await supabase
        .from('photo_sources')
        .update({
          status,
          last_result: result.slice(0, 1000),
          last_synced_at: new Date().toISOString(),
        })
        .eq('id', source.id);
    }
  }
  return lines;
}

export async function runSyncCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const options = parseCliArgs(argv);
  do {
    const lines = await syncOnce(options);
    console.log(
      lines.length > 0 ? lines.join('\n') : 'No photo folders have been added in Officer Tools.',
    );
    if (options.dryRun) console.log('Dry run: nothing was written.');
    if (options.watch) await new Promise((resolve) => setTimeout(resolve, WATCH_INTERVAL_MS));
  } while (options.watch);
}

const isMain = Boolean(process.argv[1] && process.argv[1].includes('sync-event-photos'));

if (isMain) {
  runSyncCli().catch((err) => {
    console.error('Photo sync failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
