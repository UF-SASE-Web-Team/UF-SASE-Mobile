import { signupDeadline } from '@/lib/signupDeadline';

describe('signupDeadline', () => {
  const closesAt = '2026-12-02T05:00:00Z'; // Wed, Dec 2, 12:00 AM in Gainesville

  it('invites members to sign up before the deadline', () => {
    expect(signupDeadline(closesAt, new Date('2026-12-01T12:00:00Z'))).toEqual({
      label: 'Sign up by Wed, Dec 2, 12:00 AM',
      closed: false,
    });
  });

  it('says sign-ups are closed once the deadline passes', () => {
    expect(signupDeadline(closesAt, new Date('2026-12-02T05:00:00Z'))).toEqual({
      label: 'Sign-ups closed Wed, Dec 2, 12:00 AM',
      closed: true,
    });
  });

  it('shows nothing for events without a deadline', () => {
    expect(signupDeadline(null)).toBeNull();
    expect(signupDeadline('not a date')).toBeNull();
  });
});
