// Turns rows posted by the SERC registration sheet into serc_registrations rows.
// Kept free of Deno APIs so it can be unit tested with Jest.

export type RegistrationRow = {
  email: string;
  full_name: string | null;
  school: string | null;
  registered_at: string | null;
  paid: boolean;
};

/** Most rows one request may carry; a full backfill of the sheet fits easily. */
export const MAX_ROWS = 5000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** A cell may hold more than one address, e.g. "a@ufl.edu / a@gmail.com". */
const EMAIL_SEPARATORS = /[\s,;/]+/;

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

/** Every valid address in a row: `emails` (one per form field) and/or `email`. */
function emailsOf(item: Record<string, unknown>): string[] {
  const cells: unknown[] = Array.isArray(item.emails) ? [...item.emails] : [];
  if (item.email !== undefined) cells.push(item.email);
  const found = new Set<string>();
  for (const cell of cells) {
    const raw = text(cell);
    if (!raw) continue;
    for (const part of raw.toLowerCase().split(EMAIL_SEPARATORS)) {
      if (EMAIL.test(part)) found.add(part);
    }
  }
  return [...found];
}

function earliest(a: string | null, b: string | null): string | null {
  if (!a || !b) return a ?? b;
  return a < b ? a : b;
}

/**
 * Validates `{ registrations: [...] }`. Each row becomes one registration per
 * email it gives, so a registrant can sign up with either address. Rows without
 * a usable email are skipped and counted, so one bad response doesn't block the
 * rest of the sheet.
 *
 * When an email appears in more than one row (a re-submitted form), the later
 * row's name and school win, the earliest timestamp is kept, and the email
 * counts as paid if any of its rows is marked Paid.
 */
export function parseRegistrations(body: unknown): { rows: RegistrationRow[]; skipped: number } {
  const list = (body as { registrations?: unknown } | null)?.registrations;
  if (!Array.isArray(list)) throw new Error('Expected { registrations: [...] }');
  if (list.length > MAX_ROWS) throw new Error(`At most ${MAX_ROWS} registrations per request`);

  const byEmail = new Map<string, RegistrationRow>();
  let skipped = 0;
  for (const entry of list) {
    const item = (entry ?? {}) as Record<string, unknown>;
    const emails = emailsOf(item);
    if (!emails.length) {
      skipped++;
      continue;
    }
    const paid = text(item.payment_status)?.toLowerCase() === 'paid';
    const registered_at = timestamp(item.registered_at);
    for (const email of emails) {
      const previous = byEmail.get(email);
      byEmail.delete(email);
      byEmail.set(email, {
        email,
        full_name: text(item.full_name),
        school: text(item.school),
        registered_at: earliest(previous?.registered_at ?? null, registered_at),
        paid: paid || (previous?.paid ?? false),
      });
    }
  }
  return { rows: [...byEmail.values()], skipped };
}
