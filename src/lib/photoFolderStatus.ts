import type { PhotoSource } from '@/types/admin';

const dayFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/New_York',
});

/** What the last import of an event's photo folder did, for the officer editing it. */
export function photoFolderStatus(folder: PhotoSource | null): {
  text: string;
  failed: boolean;
} | null {
  if (!folder) return null;
  if (folder.status === 'pending') {
    return { text: 'Waiting for the next import (every few minutes).', failed: false };
  }
  const when = folder.last_synced_at
    ? ` · ${dayFormat.format(new Date(folder.last_synced_at))}`
    : '';
  if (folder.status === 'failed') {
    return { text: `Import failed: ${folder.last_result ?? 'unknown error'}${when}`, failed: true };
  }
  return { text: `Last import: ${folder.last_result ?? 'done'}${when}`, failed: false };
}
