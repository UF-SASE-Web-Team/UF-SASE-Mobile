// Signs the live quiz host page in as the officer who approved its code in
// the app (see the quiz_host_pairing migration).
//
// The website polls with {pairing_id, secret}. Once an officer has approved
// the code, this returns a one-time token hash the browser exchanges for a
// session with supabase.auth.verifyOtp. Nothing is emailed.

import { createClient } from 'jsr:@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  let pairingId: unknown;
  let secret: unknown;
  try {
    ({ pairing_id: pairingId, secret } = await req.json());
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }
  if (
    typeof pairingId !== 'string' ||
    typeof secret !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(pairingId) ||
    !/^[0-9a-f]{64}$/.test(secret)
  ) {
    return json({ error: 'Invalid request' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: claim, error } = await admin.rpc('claim_quiz_host_pairing', {
    p_pairing_id: pairingId,
    p_secret: secret,
  });
  if (error) {
    console.error('Claim failed:', error.message);
    return json({ error: 'Sign-in unavailable' }, 500);
  }
  if (claim?.status !== 'approved') return json({ status: claim?.status ?? 'invalid' });

  const { data: user, error: userError } = await admin.auth.admin.getUserById(claim.user_id);
  if (userError || !user.user?.email) {
    console.error('Officer lookup failed:', userError?.message);
    return json({ error: 'Sign-in unavailable' }, 500);
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email: user.user.email,
  });
  if (linkError || !link.properties?.hashed_token) {
    console.error('Token failed:', linkError?.message);
    return json({ error: 'Sign-in unavailable' }, 500);
  }

  return json({ status: 'approved', token_hash: link.properties.hashed_token });
});
