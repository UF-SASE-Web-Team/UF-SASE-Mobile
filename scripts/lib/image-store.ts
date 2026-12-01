/// <reference types="node" />

import { UTApi, UTFile } from 'uploadthing/server';

/**
 * UploadThing, where the app's images live: downloads are free, so hundreds of
 * members opening galleries never run up Supabase egress. Needs UPLOADTHING_TOKEN.
 *
 * The database keeps bucket paths (`event-photos/<event>/<photo>.webp`). Each
 * path is stored under a fixed UploadThing name, so the app can build the link
 * from the path alone: https://<app id>.ufs.sh/f/<name>.
 */

/** The UploadThing name for a bucket path: slashes become underscores. Must match src/lib/assets.ts. */
export function imageId(path: string): string {
  return path.replace(/^\/+/, '').replace(/\//g, '_');
}

/** The app id inside an UploadThing token (a base64 JSON blob). */
export function appIdFromToken(token: string): string {
  const parsed = JSON.parse(Buffer.from(token, 'base64').toString('utf8')) as { appId?: unknown };
  if (typeof parsed.appId !== 'string' || !parsed.appId) {
    throw new Error('UPLOADTHING_TOKEN is not a valid UploadThing token.');
  }
  return parsed.appId;
}

/** The public link for a bucket path. */
export function imageUrl(appId: string, path: string): string {
  return `https://${appId}.ufs.sh/f/${imageId(path)}`;
}

/**
 * The UploadThing token. Read from the environment, or from the project's .env
 * when it isn't set there (variables already set always win).
 */
export function readUploadThingToken(env: Record<string, string | undefined> = process.env) {
  if (env === process.env && !env.UPLOADTHING_TOKEN) {
    try {
      process.loadEnvFile('.env');
    } catch {
      // No .env: uploads go to Supabase storage instead.
    }
  }
  return env.UPLOADTHING_TOKEN?.trim() || null;
}

export interface ImageStore {
  appId: string;
  /** Uploads a file under its path's name. Images never change, so one that's already there is kept. */
  put(path: string, body: Uint8Array, contentType: string): Promise<void>;
  exists(path: string): Promise<boolean>;
}

type Uploader = Pick<UTApi, 'uploadFiles'>;

export function createImageStore(
  token: string,
  deps: { uploader?: Uploader; fetcher?: typeof fetch } = {},
): ImageStore {
  const appId = appIdFromToken(token);
  const uploader = deps.uploader ?? new UTApi({ token });
  const fetcher = deps.fetcher ?? fetch;

  const exists = async (path: string) => {
    const response = await fetcher(imageUrl(appId, path), { method: 'HEAD' });
    return response.ok;
  };

  return {
    appId,
    exists,
    async put(path, body, contentType) {
      if (await exists(path)) return;
      const name = imageId(path);
      const file = new UTFile([new Uint8Array(body)], name, { customId: name, type: contentType });
      const result = await uploader.uploadFiles(file);
      if (result.error) throw new Error(`Upload of ${path} failed: ${result.error.message}`);
    },
  };
}
