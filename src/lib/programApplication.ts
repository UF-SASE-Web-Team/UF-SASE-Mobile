import { normalizeLinkUrl } from '@/lib/eventDraft';

export type ApplicationState = 'none' | 'upcoming' | 'open' | 'closed';

interface ApplicationWindow {
  application_url: string | null;
  opens_at: string | null;
  closes_at: string | null;
}

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/New_York',
});

/**
 * Where a program's application stands, matching what Home's "Open
 * Applications" shows: open from its opening date until it closes.
 */
export function applicationStatus(
  program: ApplicationWindow,
  now: Date = new Date(),
): { state: ApplicationState; label: string } {
  const opensAt = program.opens_at ? new Date(program.opens_at) : null;
  const closesAt = program.closes_at ? new Date(program.closes_at) : null;
  if (!program.application_url && !opensAt && !closesAt) {
    return { state: 'none', label: 'No application' };
  }
  if (closesAt && closesAt <= now) {
    return { state: 'closed', label: `Closed ${shortDate.format(closesAt)}` };
  }
  if (opensAt && opensAt > now) {
    return { state: 'upcoming', label: `Opens ${shortDate.format(opensAt)}` };
  }
  return {
    state: 'open',
    label: closesAt ? `Open until ${shortDate.format(closesAt)}` : 'Open',
  };
}

/** What an officer edits on a program's application. */
export interface ApplicationDraft {
  url: string;
  opensAt: Date | null;
  closesAt: Date | null;
}

export function draftFromProgram(program: ApplicationWindow): ApplicationDraft {
  return {
    url: program.application_url ?? '',
    opensAt: program.opens_at ? new Date(program.opens_at) : null,
    closesAt: program.closes_at ? new Date(program.closes_at) : null,
  };
}

/** Field-level problems, keyed by field. Empty when it can be saved. */
export function validateApplicationDraft(
  draft: ApplicationDraft,
): Partial<Record<keyof ApplicationDraft, string>> {
  const errors: Partial<Record<keyof ApplicationDraft, string>> = {};
  const url = draft.url.trim();
  if (!url && (draft.opensAt || draft.closesAt)) {
    errors.url = 'Add the application link before setting dates.';
  } else if (url && !/^https:\/\/\S+$/i.test(normalizeLinkUrl(url))) {
    errors.url = 'Use a full https:// link.';
  }
  if (draft.opensAt && draft.closesAt && draft.closesAt <= draft.opensAt) {
    errors.closesAt = 'Applications must close after they open.';
  }
  return errors;
}
