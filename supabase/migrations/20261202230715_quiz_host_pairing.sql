-- Sign the live quiz host page in from the app, instead of typing a password
-- on a shared projector laptop.
--
-- 1. The website (signed out) asks for a pairing: it gets a 6-digit code to
--    show on screen and a secret it keeps to itself.
-- 2. An officer enters (or scans) the code in the app and approves it.
-- 3. The website, polling with its secret, claims the approved pairing through
--    the quiz-host-claim Edge Function, which signs the browser in as that
--    officer. Only the browser holding the secret can claim it, only once, and
--    only within 5 minutes.

create table public.quiz_host_pairings (
  id uuid primary key default gen_random_uuid(),
  code text not null check (code ~ '^[0-9]{6}$'),
  secret_hash text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '5 minutes',
  approved_by uuid references public.profiles (id) on delete cascade,
  approved_at timestamptz,
  claimed_at timestamptz
);

-- A code is unique among pairings still waiting to be approved.
create unique index quiz_host_pairings_open_code
  on public.quiz_host_pairings (code) where approved_by is null;
create index quiz_host_pairings_expires_at_idx on public.quiz_host_pairings (expires_at);
create index quiz_host_pairings_approved_by_idx on public.quiz_host_pairings (approved_by);

-- No client policies: only the functions below touch it.
alter table public.quiz_host_pairings enable row level security;
revoke all on table public.quiz_host_pairings from anon, authenticated;

-- Called by the signed-out website. Returns {pairing_id, code, secret, expires_at}.
create or replace function public.create_quiz_host_pairing()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret text := encode(extensions.gen_random_bytes(32), 'hex');
  v_code text;
  v_pairing public.quiz_host_pairings;
begin
  delete from public.quiz_host_pairings where expires_at < now() - interval '1 hour';

  -- Anyone can ask, so cap how many can be waiting at once.
  if (select count(*) from public.quiz_host_pairings where approved_by is null and expires_at > now()) >= 200 then
    raise exception 'Too many sign-in codes right now. Try again in a minute.';
  end if;

  for i in 1..10 loop
    v_code := lpad((floor(random() * 1000000))::integer::text, 6, '0');
    begin
      insert into public.quiz_host_pairings (code, secret_hash)
      values (v_code, encode(extensions.digest(v_secret, 'sha256'), 'hex'))
      returning * into v_pairing;
      exit;
    exception when unique_violation then
      -- An expired pairing may still hold the code; free it and retry.
      delete from public.quiz_host_pairings
      where code = v_code and approved_by is null and expires_at < now();
    end;
  end loop;

  if v_pairing.id is null then
    raise exception 'Could not make a sign-in code. Try again.';
  end if;

  return jsonb_build_object(
    'pairing_id', v_pairing.id,
    'code', v_pairing.code,
    'secret', v_secret,
    'expires_at', v_pairing.expires_at
  );
end;
$$;

grant execute on function public.create_quiz_host_pairing() to anon, authenticated;
revoke execute on function public.create_quiz_host_pairing() from public;

-- An officer approves the code shown on the website from the app.
create or replace function public.approve_quiz_host_pairing(p_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_officer() then
    raise exception 'Officers only' using errcode = '42501';
  end if;

  update public.quiz_host_pairings
  set approved_by = (select auth.uid()), approved_at = now()
  where code = trim(p_code) and approved_by is null and expires_at > now();

  if not found then
    raise exception 'That code is wrong or has expired. Check the website for a new one.';
  end if;
  return true;
end;
$$;

grant execute on function public.approve_quiz_host_pairing(text) to authenticated;
revoke execute on function public.approve_quiz_host_pairing(text) from public, anon;

-- Used only by the quiz-host-claim Edge Function (service role).
-- Returns {status: 'pending' | 'expired' | 'invalid' | 'approved', user_id}.
-- A successful claim is single use.
create or replace function public.claim_quiz_host_pairing(p_pairing_id uuid, p_secret text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pairing public.quiz_host_pairings;
begin
  select * into v_pairing
  from public.quiz_host_pairings
  where id = p_pairing_id
    and secret_hash = encode(extensions.digest(coalesce(p_secret, ''), 'sha256'), 'hex')
  for update;

  if not found or v_pairing.claimed_at is not null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if v_pairing.expires_at < now() then
    return jsonb_build_object('status', 'expired');
  end if;
  if v_pairing.approved_by is null then
    return jsonb_build_object('status', 'pending');
  end if;
  -- Still an officer when the browser signs in.
  if not exists (
    select 1 from public.profiles where id = v_pairing.approved_by and role = 'officer'
  ) then
    return jsonb_build_object('status', 'invalid');
  end if;

  update public.quiz_host_pairings set claimed_at = now() where id = v_pairing.id;
  return jsonb_build_object('status', 'approved', 'user_id', v_pairing.approved_by);
end;
$$;

revoke execute on function public.claim_quiz_host_pairing(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_quiz_host_pairing(uuid, text) to service_role;
