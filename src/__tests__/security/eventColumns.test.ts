import fs from 'node:fs';
import path from 'node:path';

/**
 * Keeps the app ready for supabase/pending/close_event_checkin_code_leak.sql,
 * which stops members reading events' check-in codes by refusing `select *`
 * on events. Once applied, any app code that reads every event column breaks.
 */
const root = path.resolve(__dirname, '../../..');
const pendingFix = fs.readFileSync(
  path.join(root, 'supabase/pending/close_event_checkin_code_leak.sql'),
  'utf8',
);

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) && !full.endsWith('types/supabase.ts') ? [full] : [];
  });
}

/** Every query that reads events: `.from('events')…select(…)` chains and embedded `events(…)`. */
function eventReads(): { file: string; columns: string }[] {
  const reads: { file: string; columns: string }[] = [];
  for (const file of sourceFiles(path.join(root, 'src'))) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(/\.from\(\s*['"]events['"]\s*\)/g)) {
      // The statement this `from` starts, up to the next semicolon.
      const statement = text.slice(match.index, text.indexOf(';', match.index));
      const select = statement.match(/\.select\(\s*(`[^`]*`|'[^']*'|"[^"]*"|[A-Z_]+)/);
      if (!select) continue;
      let columns = select[1];
      // A named constant: read its value from the same file.
      if (/^[A-Z_]+$/.test(columns)) {
        const constant = text.match(
          new RegExp(`${columns}\\s*=\\s*\\n?\\s*(['"\`])([\\s\\S]*?)\\1`),
        );
        columns = constant ? constant[2] : '';
      }
      reads.push({ file: path.relative(root, file), columns });
    }
    for (const match of text.matchAll(/\bevents(?:![\w]+)?\(([^)]*)\)/g)) {
      reads.push({ file: path.relative(root, file), columns: match[1] });
    }
  }
  return reads;
}

describe('event check-in code privacy', () => {
  it('finds the app’s event queries', () => {
    expect(eventReads().length).toBeGreaterThan(0);
  });

  it('never reads every event column, so hiding check-in codes cannot break the app', () => {
    const offenders = eventReads().filter(({ columns }) => {
      const topLevel = columns.replace(/\w+(?::\w+)?(?:![\w]+)?\([^)]*\)/g, '');
      return /(^|[\s,`'"])\*([\s,`'"]|$)/.test(topLevel) || /\bcheckin_code\b/.test(topLevel);
    });
    expect(offenders).toEqual([]);
  });

  it('lets members read every event column except the check-in code once the fix is applied', () => {
    const types = fs.readFileSync(path.join(root, 'src/types/supabase.ts'), 'utf8');
    const row = types.match(/\n\s{6}events: \{\n\s+Row: \{([\s\S]*?)\n\s+\};/);
    expect(row).not.toBeNull();
    const tableColumns = [...row![1].matchAll(/^\s+(\w+):/gm)].map((m) => m[1]);

    const granted = pendingFix.match(/grant select \(([\s\S]*?)\) on table public\.events/);
    expect(granted).not.toBeNull();
    const grantedColumns = granted![1].split(',').map((column) => column.trim());

    expect(grantedColumns.sort()).toEqual(
      tableColumns.filter((column) => column !== 'checkin_code').sort(),
    );
  });
});
