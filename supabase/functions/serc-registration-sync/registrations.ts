// Turns rows posted by the SERC registration sheet into serc_registrations rows.
// Kept free of Deno APIs so it can be unit tested with Jest.

export type RegistrationRow = {
  email: string;
  full_name: string | null;
  school: string | null;
  registered_at: string | null;
};

/** Most rows one request may carry; a full backfill of the sheet fits easily. */
export const MAX_ROWS = 5000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function text(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const trimmed = String(value).replace(/\s+/g, ' ').trim();
  return trimmed || null;
}

function timestamp(value: unknown): string | null {
  const raw = text(value);
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/**
 * Validates `{ registrations: [...] }`. Rows without a usable email are skipped
 * and counted, so one bad response doesn't block the rest of the sheet. When the
 * same email appears twice, the later row wins, like a re-submitted form.
 */
export function parseRegistrations(body: unknown): { rows: RegistrationRow[]; skipped: number } {
  const list = (body as { registrations?: unknown } | null)?.registrations;
  if (!Array.isArray(list)) throw new Error('Expected { registrations: [...] }');
  if (list.length > MAX_ROWS) throw new Error(`At most ${MAX_ROWS} registrations per request`);

  const byEmail = new Map<string, RegistrationRow>();
  let skipped = 0;
  for (const entry of list) {
    const item = (entry ?? {}) as Record<string, unknown>;
    const email = text(item.email)?.toLowerCase();
    if (!email || !EMAIL.test(email)) {
      skipped++;
      continue;
    }
    byEmail.delete(email);
    byEmail.set(email, {
      email,
      full_name: text(item.full_name),
      school: text(item.school),
      registered_at: timestamp(item.registered_at),
    });
  }
  return { rows: [...byEmail.values()], skipped };
}
