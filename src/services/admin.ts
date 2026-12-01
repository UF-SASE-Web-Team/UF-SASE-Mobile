// Officer-only data access. The database enforces who can do what (is_officer
// policies and RPCs); these functions only shape requests and responses.
import { getImagesBaseUrl } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { normalizeLinkUrl } from '@/lib/eventDraft';
import { prepareFlyer } from '@/lib/flyerImage';
import type { ApplicationDraft } from '@/lib/programApplication';
import type { Database } from '@/types/supabase';
import type {
  AdminEventSummary,
  AdminProgram,
  AttendanceRow,
  EventDraft,
  MemberSearchResult,
  PhotoSource,
} from '@/types/admin';

const FLYER_BUCKET = 'public-assets';
const FLYER_FOLDER = 'event-flyers';

export async function listAdminEvents(): Promise<AdminEventSummary[]> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, type, starts_at, location_name, check_ins(count)')
    .order('starts_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((event) => ({
    id: event.id,
    title: event.title,
    type: event.type,
    startsAt: event.starts_at,
    locationName: event.location_name,
    checkInCount: (event.check_ins as unknown as { count: number }[])[0]?.count ?? 0,
  }));
}

/**
 * Creates or updates an event and its links. Returns the event ID. Link order
 * follows the draft, and the link marked RSVP becomes the event's RSVP link.
 */
export async function saveEvent(draft: EventDraft, eventId?: string): Promise<string> {
  const fields = {
    title: draft.title.trim(),
    type: draft.type,
    starts_at: draft.startsAt.toISOString(),
    ends_at: draft.endsAt.toISOString(),
    signup_closes_at: draft.signupClosesAt?.toISOString() ?? null,
    location_name: draft.locationName.trim(),
    address: draft.address.trim() || null,
    description: draft.description.trim() || null,
    points_value: Number(draft.pointsValue),
    checkin_code: draft.checkinCode,
    flyer_url: draft.flyerUrl,
  };

  let id = eventId;
  if (id) {
    const { error } = await supabase.from('events').update(fields).eq('id', id);
    if (error) throw error;
  } else {
    const { data, error } = await supabase.from('events').insert(fields).select('id').single();
    if (error) throw error;
    id = data.id;
  }

  await saveEventLinks(id, draft);
  return id;
}

async function saveEventLinks(eventId: string, draft: EventDraft) {
  const { data: existing, error: loadError } = await supabase
    .from('event_links')
    .select('id')
    .eq('event_id', eventId);
  if (loadError) throw loadError;

  const keep = new Set(draft.links.map((link) => link.id).filter(Boolean));
  const removed = (existing ?? []).map((link) => link.id).filter((id) => !keep.has(id));

  let rsvpId: string | null = null;
  for (const [index, link] of draft.links.entries()) {
    const row = {
      event_id: eventId,
      title: link.title.trim(),
      url: normalizeLinkUrl(link.url),
      display_order: index,
    };
    let linkId = link.id;
    if (linkId) {
      const { error } = await supabase.from('event_links').update(row).eq('id', linkId);
      if (error) throw error;
    } else {
      const { data, error } = await supabase.from('event_links').insert(row).select('id').single();
      if (error) throw error;
      linkId = data.id;
    }
    if (link.isRsvp) rsvpId = linkId;
  }

  const { error: rsvpError } = await supabase
    .from('events')
    .update({ rsvp: rsvpId })
    .eq('id', eventId);
  if (rsvpError) throw rsvpError;

  if (removed.length > 0) {
    const { error } = await supabase.from('event_links').delete().in('id', removed);
    if (error) throw error;
  }
}

export async function deleteEvent(eventId: string): Promise<void> {
  const { error } = await supabase.from('events').delete().eq('id', eventId);
  if (error) {
    // check_ins keeps its foreign key so points are never deleted with an event.
    if (error.code === '23503') {
      throw new Error("Members have already checked in to this event, so it can't be deleted.");
    }
    throw error;
  }
}

/** Uploads a flyer to UploadThing through the officer-only flyer-upload function. */
async function uploadFlyerToUploadThing(eventId: string, body: ArrayBuffer): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ url: string }>('flyer-upload', {
    body,
    headers: { 'Content-Type': 'image/webp', 'x-event-id': eventId },
  });
  if (error || !data?.url) throw error ?? new Error("The flyer didn't upload. Try again.");
  return data.url;
}

/** Uploads a flyer to Supabase storage, for setups without R2. */
async function uploadFlyerToSupabase(eventId: string, body: ArrayBuffer): Promise<string> {
  const path = `${FLYER_FOLDER}/${eventId}/${Date.now()}.webp`;
  const { error } = await supabase.storage
    .from(FLYER_BUCKET)
    // Each upload gets a new name, so phones and the CDN can keep it for a year.
    .upload(path, body, { contentType: 'image/webp', cacheControl: String(365 * 24 * 60 * 60) });
  if (error) throw error;
  return supabase.storage.from(FLYER_BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Converts a picked photo to a WebP under 500 KB, uploads it (to UploadThing
 * when the app's images live there, so members' downloads are free) and points
 * the event at it. Returns the flyer's public URL.
 */
export async function uploadEventFlyer(
  eventId: string,
  image: { uri: string; width: number },
): Promise<string> {
  const body = await prepareFlyer(image.uri, image.width);
  const publicUrl = getImagesBaseUrl()
    ? await uploadFlyerToUploadThing(eventId, body)
    : await uploadFlyerToSupabase(eventId, body);

  // Stored as a full URL: event screens (including older app builds) load
  // flyer_url as-is rather than resolving bucket paths.
  const { error } = await supabase
    .from('events')
    .update({ flyer_url: publicUrl })
    .eq('id', eventId);
  if (error) throw error;
  return publicUrl;
}

export async function getEventAttendance(eventId: string): Promise<AttendanceRow[]> {
  const { data, error } = await supabase.rpc('get_event_attendance', { p_event_id: eventId });
  if (error) throw error;
  return data ?? [];
}

/** Re-sends a check-in to the Google Form. False when the form sync is turned off. */
export async function resendCheckInForm(checkInId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('resend_check_in_form', {
    p_check_in_id: checkInId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function officerCheckIn(eventId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('officer_check_in', {
    p_event_id: eventId,
    p_user_id: userId,
  });
  if (error) throw error;
}

/** Members whose name or username contains the query. */
export async function searchMembers(query: string): Promise<MemberSearchResult[]> {
  // Commas and parentheses would break the PostgREST `or` filter.
  const term = query
    .trim()
    .replace(/[,()%*]/g, ' ')
    .trim();
  if (term.length < 2) return [];

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, username, avatar_url')
    .or(`full_name.ilike.%${term}%,username.ilike.%${term}%`)
    .order('full_name')
    .limit(20);
  if (error) throw error;
  return (data ?? []).map((member) => ({
    id: member.id,
    fullName: member.full_name,
    username: member.username,
    avatarUrl: member.avatar_url,
  }));
}

const PHOTO_SOURCE_COLUMNS = 'id, url, status, last_result, last_synced_at';

/** Photo folder links officers have added, newest first. */
/** The photo folder linked to an event, with what its last import did. */
export async function getEventPhotoFolder(eventId: string): Promise<PhotoSource | null> {
  const { data, error } = await supabase
    .from('photo_sources')
    .select(PHOTO_SOURCE_COLUMNS)
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Links an event to its photo folder (or unlinks it with an empty link). The
 * photo sync imports the folder's photos into this event, resized to WebP with
 * thumbnails, and keeps importing new ones. Photos already imported stay when
 * the link changes or is removed. Returns the folder now linked.
 */
export async function setEventPhotoFolder(
  eventId: string,
  url: string,
  current: PhotoSource | null,
): Promise<PhotoSource | null> {
  const next = url.trim() ? normalizeLinkUrl(url) : '';
  if (next === (current?.url ?? '')) return current;

  if (current) {
    const { error } = await supabase.from('photo_sources').delete().eq('id', current.id);
    if (error) throw error;
  }
  if (!next) return null;

  const { data, error } = await supabase
    .from('photo_sources')
    .insert({ url: next, event_id: eventId })
    .select(PHOTO_SOURCE_COLUMNS)
    .single();
  if (error) {
    if (error.code === '23505')
      throw new Error('That photo folder is already linked to another event.');
    if (error.code === '23514')
      throw new Error('Paste the full https:// link to the photo folder.');
    throw error;
  }
  return data;
}

/** Active programs, in their display order, with their application window. */
export async function listAdminPrograms(): Promise<AdminProgram[]> {
  const { data, error } = await supabase
    .from('programs')
    .select('id, name, parent_id, application_url, opens_at, closes_at')
    .eq('is_active', true)
    .order('display_order')
    .order('name');
  if (error) throw error;
  return data ?? [];
}

export async function getAdminProgram(programId: string): Promise<AdminProgram | null> {
  const { data, error } = await supabase
    .from('programs')
    .select('id, name, parent_id, application_url, opens_at, closes_at')
    .eq('id', programId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Opens, reschedules or closes a program's applications. An empty link with no
 * dates closes them. The database checks the caller is an officer.
 */
export async function setProgramApplication(
  programId: string,
  draft: ApplicationDraft,
): Promise<void> {
  const url = draft.url.trim();
  // Generated types mark every argument as a string, but the function takes
  // null dates (null clears them).
  type Args = Database['public']['Functions']['set_program_application']['Args'];
  const args = {
    p_program_id: programId,
    p_application_url: url ? normalizeLinkUrl(url) : '',
    p_opens_at: draft.opensAt?.toISOString() ?? null,
    p_closes_at: draft.closesAt?.toISOString() ?? null,
  } as unknown as Args;
  const { error } = await supabase.rpc('set_program_application', args);
  if (error) throw error;
}
