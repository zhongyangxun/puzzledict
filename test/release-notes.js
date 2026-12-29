import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const version = '1.1.1';

function runReleaseNotes(t, notes) {
  const root = mkdtempSync(join(tmpdir(), 'puzzledict-release-notes-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scriptDir = join(root, 'scripts', 'release');
  mkdirSync(scriptDir, { recursive: true });
  const script = join(scriptDir, 'version.mjs');
  copyFileSync(
    new URL('../scripts/release/version.mjs', import.meta.url),
    script,
  );
  writeFileSync(
    join(root, 'CHANGELOG.md'),
    [
      '## [Unreleased]\n\n- Pending change',
      `## [${version}] - 2026-12-28\n\n${notes}`,
      '## [1.1.0] - 2026-12-07\n\n### Added\n\n- Historical change',
      '',
    ].join('\n\n'),
  );
  const result = spawnSync(process.execPath, [script, 'notes', version], {
    encoding: 'utf8',
  });
  assert.ifError(result.error);
  return result;
}

const invalidNotes = [
  ['an empty section', '', /has no release notes/],
  [
    'a section with only headings and comments',
    '### Added\n\n<!--\n- Pending change\n-->\n\n### Fixed',
    /has no release notes/,
  ],
  [
    'duplicate dated sections',
    `### Added\n\n- Improve dictionary lookups\n\n## [${version}] - 2026-12-28\n\n- Another change`,
    /exactly one dated changelog section/,
  ],
];

for (const [name, notes, error] of invalidNotes) {
  test(`release notes reject ${name}`, (t) => {
    const result = runReleaseNotes(t, notes);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, error);
  });
}

test('release notes preserve the requested English changelog section', (t) => {
  const notes = [
    '### Added',
    '- Improve dictionary lookups  ',
    '<!--\n## [1.1.1] - 2026-12-28\n### Added\n-->',
    '### Fixed',
    '- Preserve dictionary headword capitalization',
  ].join('\n\n');
  const result = runReleaseNotes(t, notes);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `${notes}\n`);
  assert.equal(result.stderr, '');
});
