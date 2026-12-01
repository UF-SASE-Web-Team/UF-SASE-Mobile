/** Sign-up deadlines are shown in Gainesville time, like the rest of the event. */
const deadlineFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'America/New_York',
});

export interface SignupDeadline {
  /** e.g. "Sign up by Wed, Dec 2, 12:00 AM" or "Sign-ups closed Wed, Dec 2, 12:00 AM". */
  label: string;
  closed: boolean;
}

/** What to show for an event's sign-up deadline, or null when it has none. */
export function signupDeadline(
  closesAt: string | null,
  now: Date = new Date(),
): SignupDeadline | null {
  if (!closesAt) return null;
  const date = new Date(closesAt);
  if (Number.isNaN(date.getTime())) return null;
  const when = deadlineFormat.format(date);
  const closed = now >= date;
  return { label: closed ? `Sign-ups closed ${when}` : `Sign up by ${when}`, closed };
}
