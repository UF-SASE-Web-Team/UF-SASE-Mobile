// Uploads an event flyer to UploadThing for an officer. The UploadThing token
// stays here; the app sends the already-compressed WebP (under 500 KB).
//
// POST the WebP bytes with the officer's session (verify_jwt is on) and an
// `x-event-id` header. Returns { url }, the flyer's public address, which the
// app then saves as the event's flyer_url.
//
// Secret: UPLOADTHING_TOKEN.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { UTApi, UTFile } from 'npm:uploadthing@7/server';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const token = Deno.env.get('UPLOADTHING_TOKEN') ?? '';

// A little over the app's 500 KB flyer limit.
const MAX_BYTES = 600 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-event-id',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

/** WebP files start with "RIFF", a size, then "WEBP". */
function isWebp(bytes: Uint8Array): boolean {
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  return bytes.length > 12 && text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP';
}

function appIdFromToken(value: string): string | null {
  try {
    const parsed = JSON.parse(atob(value)) as { appId?: unknown };
    return typeof parsed.appId === 'string' ? parsed.appId : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const appId = appIdFromToken(token);
  if (!appId) return json({ error: 'Image storage is not set up.' }, 503);

  // Ask the database, as the caller, whether they're an officer.
  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: isOfficer, error } = await supabase.rpc('is_officer');
  if (error) return json({ error: 'Could not check your access.' }, 401);
  if (!isOfficer) return json({ error: 'Only officers can upload flyers.' }, 403);

  const eventId = req.headers.get('x-event-id') ?? '';
  if (!UUID.test(eventId)) return json({ error: 'x-event-id must be an event id.' }, 400);

  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > MAX_BYTES) return json({ error: 'This flyer is too large.' }, 413);
  if (!isWebp(bytes)) return json({ error: 'Flyers must be WebP images.' }, 415);

  // A new name per upload, matching the app's path-to-name rule
  // (event-flyers/<event>/<time>.webp → event-flyers_<event>_<time>.webp).
  const name = `event-flyers_${eventId}_${Date.now()}.webp`;
  const uploaded = await new UTApi({ token }).uploadFiles(
    new UTFile([bytes], name, { customId: name, type: 'image/webp' }),
  );
  if (uploaded.error) return json({ error: 'The flyer did not upload. Try again.' }, 502);

  return json({ url: `https://${appId}.ufs.sh/f/${name}` });
});
