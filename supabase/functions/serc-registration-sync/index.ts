// Copies SERC registrations from the registration Google Sheet into
// serc_registrations, the list of emails allowed to create an account.
//
// Called by an Apps Script bound to the sheet (see apps-script.gs), which sends the
// whole sheet on every form submission and edit, and hourly. Rows are upserted,
// never deleted, so a fix in the sheet (a typo, Payment Status set to Paid) just
// syncs again. Only rows marked paid may create an account.
// Authenticated by a shared secret (SERC_SYNC_SECRET), not a user JWT.

import { createClient } from 'jsr:@supabase/supabase-js@2';

import { parseRegistrations } from './registrations.ts';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const syncSecret = Deno.env.get('SERC_SYNC_SECRET') ?? '';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Constant-time string comparison, so the secret can't be guessed by timing. */
function safeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  if (!syncSecret || !safeEqual(req.headers.get('x-serc-sync-secret') ?? '', syncSecret)) {
    return json({ error: 'Unauthorized' }, 401);
  }

  let parsed: ReturnType<typeof parseRegistrations>;
  try {
    parsed = parseRegistrations(await req.json());
  } catch (cause) {
    return json({ error: cause instanceof Error ? cause.message : 'Invalid body' }, 400);
  }

  if (parsed.rows.length) {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const synced_at = new Date().toISOString();
    const { error } = await admin.from('serc_registrations').upsert(
      parsed.rows.map((row) => ({ ...row, synced_at })),
      { onConflict: 'email' },
    );
    if (error) return json({ error: error.message }, 500);
  }

  return json({ synced: parsed.rows.length, skipped: parsed.skipped });
});
