import { resolveAssetUrl } from '@/lib/assets';
import { supabase } from '@/lib/supabase';
import type { EventType } from '@/types/events';
import type { WrappedHighlight, WrappedSummary, WrappedTypeCount } from '@/types/wrapped';

export type { WrappedSummary };

function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    : [];
}

/**
 * The signed-in member's SASE Wrapped for the current term. Counted in the
 * database from app and Google Form check-ins; one row comes back.
 */
export async function getWrapped(): Promise<WrappedSummary> {
  const { data, error } = await supabase.rpc('get_wrapped').single();
  if (error) throw error;

  const typeCounts: WrappedTypeCount[] = list(data?.type_counts).map((item) => ({
    type: item.type as EventType,
    count: Number(item.count) || 0,
  }));
  const highlights: WrappedHighlight[] = list(data?.highlights).map((item) => ({
    title: String(item.title ?? ''),
    type: item.type as EventType,
    startsAt: String(item.starts_at ?? ''),
  }));
  const programs = Array.isArray(data?.programs)
    ? data.programs.filter((name): name is string => typeof name === 'string')
    : [];

  return {
    termName: data?.term_name ?? null,
    eventsAttended: data?.events_attended ?? 0,
    eventsHeld: data?.events_held ?? 0,
    points: data?.points ?? 0,
    topType: data?.top_type ?? null,
    typeCounts,
    firstEventTitle: data?.first_event_title ?? null,
    firstEventAt: data?.first_event_at ?? null,
    firstEventPhotoUrl: resolveAssetUrl(data?.first_event_photo ?? null),
    highlights,
    attendanceRank: data?.attendance_rank ?? null,
    attendees: data?.attendees ?? 0,
    programs,
  };
}
