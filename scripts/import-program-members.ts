/// <reference types="node" />

// Adds program members from a spreadsheet of UFIDs.
//
// Input is a CSV with "member id" (UFID), "name" and "which program" columns,
// like the "Program Membership" tab of the attendance workbook. A member whose
// UFID already belongs to an account is added to the program right away. Anyone
// else waits, and is added automatically when an account claims that UFID.
// The file holds UFIDs: keep it out of the repo. Nothing here prints a UFID.

import fs from 'node:fs';

import { normalizeUfid, parseCsv } from './import-form-checkins.ts';

export interface ProgramOption {
  slug: string;
  name: string;
}

export interface ProgramMemberRow {
  ufid: string;
  name: string;
  programSlug: string;
}

function key(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

/** The program a free-typed cell such as "interns" or "Mentor-Mentee" refers to. */
export function matchProgram(value: string, programs: ProgramOption[]): string | null {
  const wanted = key(value);
  if (!wanted) return null;
  const match = programs.find(
    (program) => key(program.slug) === wanted || key(program.name) === wanted,
  );
  return match?.slug ?? null;
}

/**
 * Reads the members to add. A cell can list several programs separated by
 * commas, slashes or semicolons. Rows without a program are ignored; rows with
 * a bad UFID or an unknown program are reported.
 */
export function readProgramMembers(
  rows: string[][],
  programs: ProgramOption[],
): { members: ProgramMemberRow[]; unknownPrograms: string[]; badUfids: number } {
  const [header, ...body] = rows;
  if (!header) throw new Error('The file is empty.');
  const column = (pattern: RegExp) => header.findIndex((title) => pattern.test(title.trim()));
  const ufidColumn = column(/^(member\s*id|uf\s*id)$/i);
  const nameColumn = column(/^(full\s*)?name$/i);
  const programColumn = column(/program/i);
  if (ufidColumn < 0 || nameColumn < 0 || programColumn < 0) {
    throw new Error('Expected "member id", "name" and "which program" columns.');
  }

  const members = new Map<string, ProgramMemberRow>();
  const unknown = new Set<string>();
  let badUfids = 0;
  for (const cells of body) {
    const cell = (cells[programColumn] ?? '').trim();
    if (!cell) continue;
    const ufid = normalizeUfid(cells[ufidColumn] ?? '');
    if (!/^\d{8}$/.test(ufid)) {
      badUfids++;
      continue;
    }
    for (const part of cell
      .split(/[,;/]+/)
      .map((value) => value.trim())
      .filter(Boolean)) {
      const programSlug = matchProgram(part, programs);
      if (!programSlug) {
        unknown.add(part);
        continue;
      }
      members.set(`${ufid}|${programSlug}`, {
        ufid,
        name: (cells[nameColumn] ?? '').trim() || 'SASE member',
        programSlug,
      });
    }
  }
  return { members: [...members.values()], unknownPrograms: [...unknown], badUfids };
}

export async function runImportCli(argv: string[] = process.argv.slice(2)): Promise<void> {
  const value = (flag: string) =>
    argv.find((arg) => arg.startsWith(`${flag}=`))?.slice(flag.length + 1);
  const file = value('--file');
  const dryRun = argv.includes('--dry-run');
  if (!file) {
    console.log(
      'Usage: node scripts/import-program-members.ts --file=<members.csv> [--term=fall-2026] [--dry-run]\n' +
        'Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY. Defaults to the current term.',
    );
    process.exitCode = 1;
    return;
  }
  const url = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');

  const { createClient } = await import('@supabase/supabase-js');
  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [{ data: programs, error: programsError }, { data: term, error: termError }] =
    await Promise.all([
      supabase.from('programs').select('slug, name'),
      supabase.from('academic_terms').select('id').eq('is_current', true).maybeSingle(),
    ]);
  if (programsError) throw programsError;
  if (termError) throw termError;
  const termId = value('--term') ?? term?.id;
  if (!termId) throw new Error('No current term. Pass --term=<id>.');

  const { members, unknownPrograms, badUfids } = readProgramMembers(
    parseCsv(fs.readFileSync(file, 'utf8')),
    programs ?? [],
  );

  console.log(`Target: ${url} (${termId})`);
  console.log(`Memberships to add: ${members.length}`);
  if (badUfids > 0) console.log(`Skipped ${badUfids} rows without a valid UFID.`);
  if (unknownPrograms.length > 0) console.log(`Unknown programs: ${unknownPrograms.join(', ')}`);
  if (dryRun) {
    console.log('Dry run: nothing was written.');
    return;
  }

  const counts: Record<string, number> = { added: 0, pending: 0 };
  for (const member of members) {
    const { data, error } = await supabase.rpc('add_program_member_by_ufid', {
      p_ufid: member.ufid,
      p_program_slug: member.programSlug,
      p_academic_term: termId,
      p_display_name: member.name,
    });
    if (error) throw error;
    counts[data as string] = (counts[data as string] ?? 0) + 1;
  }
  console.log(
    `Added now: ${counts.added}. Waiting for the member to claim their UFID: ${counts.pending}.`,
  );
}

const isMain = Boolean(process.argv[1] && process.argv[1].includes('import-program-members'));

if (isMain) {
  runImportCli().catch((err) => {
    console.error('Import failed:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
