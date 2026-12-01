// Matches a free-text event name plus a date to an app event. Shared by the
// form check-in import (form answer + submission time) and the event photo
// sync (folder name + folder date).

export interface EventCandidate {
  id: string;
  title: string;
  starts_at: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(' ')
    .filter((word) => word.length > 1 && !/^\d+$/.test(word));
}

/** How many distinct words (ignoring bare numbers) two names share. */
export function sharedWords(a: string, b: string): number {
  const other = new Set(words(b));
  return new Set(words(a).filter((word) => other.has(word))).size;
}

/** Numbers in a name, e.g. the 4 in "GBM 4", so "GBM 3" never matches "GBM 4". */
function numbers(text: string): string[] {
  return text.match(/\d+/g) ?? [];
}

function numbersAgree(a: string, b: string): boolean {
  const left = numbers(a);
  const right = numbers(b);
  if (left.length === 0 || right.length === 0) return true;
  return left.some((n) => right.includes(n));
}

/**
 * The event `label` refers to, given roughly when it happened. Events within
 * `windowMs` of `at` come first: a lone one wins outright, several are settled
 * by the name. Without one, the name must clearly match an event from the week
 * before. Returns null rather than guess.
 */
export function matchByDateAndTitle(
  label: string,
  at: Date,
  events: EventCandidate[],
  windowMs: number = DAY_MS / 2,
  /** Shared words a lone nearby event needs. 0 trusts the date alone. */
  minLoneScore: number = 0,
): string | null {
  const time = at.getTime();
  const scored = events
    .map((event) => {
      const starts = new Date(event.starts_at).getTime();
      return {
        event,
        gap: Math.abs(starts - time),
        age: time - starts,
        score: numbersAgree(label, event.title) ? sharedWords(label, event.title) : -1,
      };
    })
    .sort((a, b) => b.score - a.score || a.gap - b.gap);

  const near = scored.filter((candidate) => candidate.gap <= windowMs);
  if (near.length === 1) return near[0].score >= minLoneScore ? near[0].event.id : null;
  if (near.length > 1) {
    const [best, next] = near;
    return best.score > next.score && best.score > 0 ? best.event.id : null;
  }

  const recent = scored.filter(
    (candidate) => candidate.age >= 0 && candidate.age <= 7 * DAY_MS && candidate.score >= 2,
  );
  if (recent.length === 0) return null;
  if (recent.length > 1 && recent[0].score === recent[1].score) return null;
  return recent[0].event.id;
}
