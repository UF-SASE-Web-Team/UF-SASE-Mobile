import type { ProfileAvatarId } from '@/lib/profileAvatars';
import type { EventType } from '@/types/events';
import type { WrappedSummary } from '@/types/wrapped';

/** The scenes of a Wrapped story, in order. */
export type WrappedSceneKind =
  | 'intro'
  | 'events'
  | 'topType'
  | 'programs'
  | 'firstEvent'
  | 'attendance'
  | 'persona'
  | 'summary'
  | 'empty';

/**
 * Which scenes this member gets. A scene that would have nothing to say is
 * left out (no programs, no first event, ...). A member with no check-ins gets
 * a short story that points them at the next event.
 */
export function buildWrappedScenes(summary: WrappedSummary): WrappedSceneKind[] {
  if (summary.eventsAttended === 0) return ['intro', 'empty'];

  const scenes: WrappedSceneKind[] = ['intro', 'events'];
  if (summary.topType) scenes.push('topType');
  if (summary.programs.length > 0) scenes.push('programs');
  if (summary.firstEventTitle && summary.firstEventAt) scenes.push('firstEvent');
  // How they compare with everyone else; points stay out of Wrapped for now.
  if (summary.attendanceRank && summary.attendees > 0) scenes.push('attendance');
  if (summary.topType) scenes.push('persona');
  scenes.push('summary');
  return scenes;
}

/** "Fall 2026" → "fall"; falls back to "semester". */
export function seasonWord(termName: string | null): string {
  const first = termName?.trim().split(/\s+/)[0]?.toLowerCase();
  return first && /^(fall|spring|summer)$/.test(first) ? first : 'semester';
}

/** The headline for a member's most attended kind of event. */
export const TOP_TYPE_HEADLINES: Record<EventType, string> = {
  social: 'Socials were your vibe.',
  gbm: 'GBMs were your vibe.',
  career: 'Pro dev was your vibe.',
  service: 'Service was your vibe.',
  sports: 'Sports were your vibe.',
  team: 'Team projects were your vibe.',
  other: 'Trying new things was your vibe.',
};

/** Short labels for the category ranking; matches the event tags. */
export const TYPE_LABELS: Record<EventType, string> = {
  gbm: 'GBM',
  career: 'Pro Dev',
  social: 'Social',
  service: 'Service',
  sports: 'Sports',
  team: 'Team',
  other: 'Other',
};

export interface WrappedPersona {
  name: string;
  blurb: string;
  /** The profile picture character that stands for this persona. */
  avatar: ProfileAvatarId;
}

export const PERSONAS: Record<EventType, WrappedPersona> = {
  social: {
    name: 'The Social Butterfly',
    blurb: 'You never met a potluck you didn’t like. Most of your check-ins were socials.',
    avatar: 'sase-cat',
  },
  gbm: {
    name: 'The Regular',
    blurb: 'Front row at the GBMs. If SASE had a usual seat, it would be yours.',
    avatar: 'sase-gator',
  },
  career: {
    // Non-breaking hyphen, so the name never splits across lines.
    name: 'The Go‑Getter',
    blurb: 'Workshops, info sessions, career fairs. Your resume felt this semester.',
    avatar: 'sase-sweeter',
  },
  service: {
    name: 'The Helping Hand',
    blurb: 'You showed up for the community, again and again.',
    avatar: 'sase-mantis',
  },
  sports: {
    name: 'The Competitor',
    blurb: 'Pickleball, volleyball, the SASEian Games. You came to play.',
    avatar: 'sase-shark',
  },
  team: {
    name: 'The Builder',
    blurb: 'Meetings, prototypes and late nights. You made things happen.',
    avatar: 'saseski',
  },
  other: {
    name: 'The Explorer',
    blurb: 'You tried a bit of everything SASE had to offer.',
    avatar: 'sase-mantis',
  },
};

/** "Top 5%" style share of members, never below 1%. */
export function topPercent(rank: number | null, attendees: number): number | null {
  if (!rank || attendees <= 0) return null;
  return Math.max(1, Math.ceil((rank / attendees) * 100));
}

/** e.g. "August 22" in Gainesville time. */
export function formatWrappedDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    timeZone: 'America/New_York',
  });
}

/** "My Fall 2026 in SASE": the title of the share card. */
export function wrappedShareTitle(termName: string | null): string {
  return `My ${termName ?? 'semester'} in SASE`;
}

/** The text sent with the share card, for apps that take a caption. */
export function wrappedShareMessage(summary: WrappedSummary): string {
  const lines = [
    `${wrappedShareTitle(summary.termName)}:`,
    `${summary.eventsAttended} ${summary.eventsAttended === 1 ? 'event' : 'events'}`,
  ];
  if (summary.programs.length > 0) {
    lines.push(summary.programs.join(' · '));
  }
  if (summary.topType) lines.push(PERSONAS[summary.topType].name);
  return lines.join('\n');
}
