import { profileAvatars } from '@/lib/profileAvatars';
import {
  buildWrappedScenes,
  PERSONAS,
  seasonWord,
  topPercent,
  wrappedShareMessage,
  wrappedShareTitle,
} from '@/lib/wrapped';
import type { WrappedSummary } from '@/types/wrapped';

const summary: WrappedSummary = {
  termName: 'Fall 2026',
  eventsAttended: 12,
  eventsHeld: 24,
  points: 18,
  topType: 'social',
  typeCounts: [{ type: 'social', count: 5 }],
  firstEventTitle: 'FES Field Day',
  firstEventAt: '2026-08-22T16:00:00Z',
  firstEventPhotoUrl: null,
  highlights: [],
  attendanceRank: 7,
  attendees: 142,
  programs: ['Interns'],
};

describe('Wrapped scenes', () => {
  it('tells the full story for an active member', () => {
    expect(buildWrappedScenes(summary)).toEqual([
      'intro',
      'events',
      'topType',
      'programs',
      'firstEvent',
      'attendance',
      'persona',
      'summary',
    ]);
  });

  it('leaves out scenes with nothing to say', () => {
    expect(
      buildWrappedScenes({ ...summary, programs: [], firstEventTitle: null, firstEventAt: null }),
    ).toEqual(['intro', 'events', 'topType', 'attendance', 'persona', 'summary']);
  });

  it('shows attendance, never points, and skips it without a rank', () => {
    expect(buildWrappedScenes(summary)).not.toContain('points');
    expect(buildWrappedScenes({ ...summary, attendanceRank: null })).not.toContain('attendance');
  });

  it('gives a member without check-ins a short story', () => {
    expect(buildWrappedScenes({ ...summary, eventsAttended: 0 })).toEqual(['intro', 'empty']);
  });

  it('reads the season from the term name', () => {
    expect(seasonWord('Fall 2026')).toBe('fall');
    expect(seasonWord('Spring 2027')).toBe('spring');
    expect(seasonWord(null)).toBe('semester');
    expect(seasonWord('Term 3')).toBe('semester');
  });

  it('rounds the top share up and never below 1%', () => {
    expect(topPercent(7, 142)).toBe(5);
    expect(topPercent(1, 1000)).toBe(1);
    expect(topPercent(null, 142)).toBeNull();
    expect(topPercent(3, 0)).toBeNull();
  });

  it('titles the share card with the semester', () => {
    expect(wrappedShareTitle('Fall 2026')).toBe('My Fall 2026 in SASE');
    expect(wrappedShareTitle(null)).toBe('My semester in SASE');
  });

  it('shares events and programs, leaving points out for now', () => {
    const message = wrappedShareMessage(summary);
    expect(message).toContain('12 events');
    expect(message).toContain('Interns');
    expect(message).not.toContain('points');
  });

  it('gives every persona one of the profile picture characters', () => {
    const ids = profileAvatars.map((avatar) => avatar.id as string);
    for (const persona of Object.values(PERSONAS)) {
      expect(ids).toContain(persona.avatar);
    }
  });
});
