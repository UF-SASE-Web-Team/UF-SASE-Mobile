import { Database } from '@/types/supabase';

/** An event as members can read it: the check-in code stays in the database. */
export type EventRow = Omit<Database['public']['Tables']['events']['Row'], 'checkin_code'>;
export type EventType = Database['public']['Enums']['event_type'];
export type EventPhotoRow = Database['public']['Tables']['event_photos']['Row'];
export type EventRsvpRow = Database['public']['Tables']['event_rsvps']['Row'];

export interface EventLink {
  id: string;
  event_id: string;
  title: string;
  url: string;
  display_order?: number;
}

export interface EventWithRsvp extends EventRow {
  is_rsvped?: boolean;
  has_attended?: boolean;
  /** The link `events.rsvp` points at; opened when the user RSVPs. */
  rsvp_link?: EventLink | null;
}

export interface EventWithDetails extends EventWithRsvp {
  links?: EventLink[];
  program?: {
    id: string;
    name: string;
    program_members?: {
      id: string;
      user_id: string | null;
      display_name: string;
      is_poc: boolean;
      profile?: {
        id: string;
        full_name: string | null;
        avatar_url: string | null;
      } | null;
    }[];
  } | null;
}

/** A gallery photo, with its storage path resolved to a URL. */
export interface EventPhoto {
  id: string;
  /** The full photo, for the viewer. */
  url: string;
  /** A small copy for the thumbnail row. */
  thumbUrl: string;
}
