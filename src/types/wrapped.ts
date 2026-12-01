import type { EventType } from '@/types/events';
import type { Database } from '@/types/supabase';

export type WrappedRow = Database['public']['Functions']['get_wrapped']['Returns'][number];

export interface WrappedTypeCount {
  type: EventType;
  count: number;
}

export interface WrappedHighlight {
  title: string;
  type: EventType;
  startsAt: string;
}

/** The term whose Wrapped is open, from its last weeks until a few weeks into the next term. */
export interface WrappedSeason {
  /** e.g. "Fall 2026". */
  termName: string;
  /** When the Wrapped card goes away (ISO timestamp). */
  closesAt: string;
}

/** The signed-in member's recap for the term in season. */
export interface WrappedSummary {
  /** e.g. "Fall 2026". Null when no term is current. */
  termName: string | null;
  eventsAttended: number;
  /** Events SASE held this term so far. */
  eventsHeld: number;
  points: number;
  topType: EventType | null;
  /** Most attended first. */
  typeCounts: WrappedTypeCount[];
  firstEventTitle: string | null;
  firstEventAt: string | null;
  /** A photo from the first event's gallery, as a full URL. */
  firstEventPhotoUrl: string | null;
  /** Up to five attended events, biggest first. */
  highlights: WrappedHighlight[];
  /** Rank by events attended this term. Null without check-ins. */
  attendanceRank: number | null;
  attendees: number;
  /** Programs the member belongs to this term. */
  programs: string[];
}
