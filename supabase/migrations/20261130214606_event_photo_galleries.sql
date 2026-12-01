-- Event photo galleries.
--
-- Officers paste the share link of a photo folder (photo_sources). A sync
-- worker that can reach the file server (scripts/sync-event-photos.ts) matches
-- the folder, or each dated folder inside it, to an event, shrinks the photos
-- to WebP and stores them in public-assets/event-photos/. Members read the
-- result from event_photos. Nothing is hardcoded in the app.

create type public.photo_source_status as enum ('pending', 'synced', 'failed');

-- 1. Folder links officers have added. Re-synced on every worker run, so
--    photos added to a folder later are picked up too.
create table public.photo_sources (
  id uuid primary key default gen_random_uuid(),
  url text not null,
  -- Set when the link was added for one event; otherwise folders are matched
  -- to events by their name ("11-18-2026 GBM 4").
  event_id uuid references public.events(id) on delete cascade,
  added_by uuid default auth.uid() references public.profiles(id) on delete set null,
  status public.photo_source_status not null default 'pending',
  -- What the last sync did, e.g. "12 new photos in 3 events; 2 folders unmatched".
  last_result text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  constraint photo_sources_url_https check (url ~* '^https://[^[:space:]]+$'),
  constraint photo_sources_url_key unique (url)
);

comment on table public.photo_sources is
  'Photo folder share links added by officers; imported by the sync worker.';

alter table public.photo_sources enable row level security;
revoke all on table public.photo_sources from anon, authenticated;
grant select, insert, delete on table public.photo_sources to authenticated;

create policy "officers can read photo sources"
  on public.photo_sources for select
  to authenticated
  using ((select public.is_officer()));

create policy "officers can add photo sources"
  on public.photo_sources for insert
  to authenticated
  with check ((select public.is_officer()) and status = 'pending');

create policy "officers can remove photo sources"
  on public.photo_sources for delete
  to authenticated
  using ((select public.is_officer()));

-- 2. Imported photos. Written only by the sync worker (service role).
create table public.event_photos (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  source_id uuid references public.photo_sources(id) on delete set null,
  -- Where the original lives in the share, so a photo is never imported twice.
  source_path text not null,
  -- Path inside the public-assets bucket.
  storage_path text not null,
  -- A small copy for gallery thumbnails, so the row doesn't download full photos.
  thumb_path text,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint event_photos_source_key unique (event_id, source_path)
);

comment on table public.event_photos is
  'Gallery photos for an event, imported from officer-added photo folders.';

create index event_photos_event_id_idx on public.event_photos (event_id, display_order);

alter table public.event_photos enable row level security;
revoke all on table public.event_photos from anon, authenticated;
grant select on table public.event_photos to authenticated;
grant delete on table public.event_photos to authenticated;

create policy "members can view event photos"
  on public.event_photos for select
  to authenticated
  using (true);

create policy "officers can remove event photos"
  on public.event_photos for delete
  to authenticated
  using ((select public.is_officer()));
