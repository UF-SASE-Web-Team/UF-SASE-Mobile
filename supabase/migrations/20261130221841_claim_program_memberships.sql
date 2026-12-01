-- Program members who don't have the app yet.
--
-- Officers know who is in each program by UFID (the attendance spreadsheet),
-- but a member's program only shows on their profile once they have an
-- account. A membership for a UFID nobody has registered waits in
-- pending_program_members and becomes a real program_members row the moment
-- an account claims that UFID.

-- 1. Memberships waiting for their member. Holds UFIDs, so no client access:
--    service role and the definer functions below only.
create table public.pending_program_members (
  id uuid primary key default gen_random_uuid(),
  ufid text not null,
  program_id uuid not null references public.programs(id) on delete cascade,
  academic_term text not null references public.academic_terms(id) on update cascade,
  display_name text not null,
  is_poc boolean not null default false,
  created_at timestamptz not null default now(),
  constraint pending_program_members_ufid_format check (ufid ~ '^[0-9]{8}$'),
  constraint pending_program_members_key unique (ufid, program_id, academic_term)
);

comment on table public.pending_program_members is
  'Program memberships keyed by UFID, waiting for an account to claim that UFID. Service role only.';

alter table public.pending_program_members enable row level security;
revoke all on table public.pending_program_members from anon, authenticated;

-- 2. Add a member to a program by UFID. Returns 'added' when an account
--    already has that UFID, 'pending' when the membership has to wait.
create or replace function public.add_program_member_by_ufid(
  p_ufid text,
  p_program_slug text,
  p_academic_term text,
  p_display_name text,
  p_is_poc boolean default false
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_program_id uuid;
  v_user_id uuid;
begin
  select id into v_program_id from public.programs where slug = p_program_slug;
  if v_program_id is null then
    raise exception 'Program not found: %', p_program_slug;
  end if;

  select user_id into v_user_id from public.profile_private where ufid = p_ufid;

  if v_user_id is not null then
    insert into public.program_members (program_id, user_id, display_name, academic_term, is_poc)
    select v_program_id, v_user_id, coalesce(p.full_name, p_display_name), p_academic_term, p_is_poc
    from public.profiles p
    where p.id = v_user_id
    on conflict (program_id, user_id, academic_term) do nothing;
    return 'added';
  end if;

  insert into public.pending_program_members (ufid, program_id, academic_term, display_name, is_poc)
  values (p_ufid, v_program_id, p_academic_term, p_display_name, p_is_poc)
  on conflict (ufid, program_id, academic_term) do nothing;
  return 'pending';
end;
$$;

revoke execute on function public.add_program_member_by_ufid(text, text, text, text, boolean)
  from public, anon, authenticated;

-- 3. When an account sets its UFID, move that UFID's waiting memberships onto
--    the account.
create or replace function public.claim_program_memberships()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.program_members (program_id, user_id, display_name, academic_term, is_poc)
  select w.program_id, new.user_id, coalesce(p.full_name, w.display_name), w.academic_term, w.is_poc
  from public.pending_program_members w
  join public.profiles p on p.id = new.user_id
  where w.ufid = new.ufid
  on conflict (program_id, user_id, academic_term) do nothing;

  delete from public.pending_program_members where ufid = new.ufid;
  return new;
end;
$$;

revoke execute on function public.claim_program_memberships() from public, anon, authenticated;

create trigger claim_program_memberships
  after insert or update of ufid on public.profile_private
  for each row execute function public.claim_program_memberships();
