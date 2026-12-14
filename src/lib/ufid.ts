export const UFID_LENGTH = 8;

/** Keeps only digits so pasted values like `1234-5678` still work. */
export function sanitizeUfid(text: string): string {
  return text.replace(/\D/g, '').slice(0, UFID_LENGTH);
}

/**
 * UF members give a UFID. SERC attendees from other schools have a `school`
 * on their profile instead and never need one.
 */
export function requiresUfid(profile: { school: string | null }): boolean {
  return profile.school === null;
}

export function isValidUfid(ufid: string): boolean {
  return new RegExp(`^\\d{${UFID_LENGTH}}$`).test(ufid);
}
