import { normalizeUfid } from '../../../scripts/import-form-checkins.ts';
import { matchProgram, readProgramMembers } from '../../../scripts/import-program-members.ts';

const programs = [
  { slug: 'interns', name: 'Interns' },
  { slug: 'mentor-mentee', name: 'Mentor Mentee' },
  { slug: 'sweet', name: 'SWEET' },
];

describe('program member import', () => {
  it('restores UFIDs that a spreadsheet turned into numbers', () => {
    expect(normalizeUfid('1.2345678E7')).toBe('12345678');
    expect(normalizeUfid('1234567')).toBe('01234567');
    expect(normalizeUfid('12345678.0')).toBe('12345678');
    expect(normalizeUfid('1234-5678')).toBe('12345678');
    expect(normalizeUfid('n/a')).toBe('');
  });

  it('matches free-typed program names', () => {
    expect(matchProgram('interns', programs)).toBe('interns');
    expect(matchProgram(' Mentor-Mentee ', programs)).toBe('mentor-mentee');
    expect(matchProgram('Chess Club', programs)).toBeNull();
  });

  it('reads one membership per member and program, ignoring rows without a program', () => {
    const result = readProgramMembers(
      [
        ['member id', 'name', 'points', 'which program'],
        ['1.2345678E7', 'Alice Gator', '4', 'interns, SWEET'],
        ['12345678', 'Alice Gator', '4', 'Interns'],
        ['87654321', 'Bob Gator', '2', ''],
        ['123', 'Cara', '1', 'interns'],
        ['55554444', 'Dana', '1', 'Chess Club'],
      ],
      programs,
    );
    expect(result.members).toEqual([
      { ufid: '12345678', name: 'Alice Gator', programSlug: 'interns' },
      { ufid: '12345678', name: 'Alice Gator', programSlug: 'sweet' },
    ]);
    expect(result.badUfids).toBe(1);
    expect(result.unknownPrograms).toEqual(['Chess Club']);
  });

  it('refuses a sheet without the expected columns', () => {
    expect(() => readProgramMembers([['Name', 'Email']], programs)).toThrow(/member id/);
  });
});
