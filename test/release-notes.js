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
const english = '### English\n\n- Improve dictionary lookups';
const chinese = '### 简体中文\n\n- 改进词典查询';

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
  ['missing English section', chinese, /exactly one "### English"/],
  [
    'missing Chinese section',
    `${english}\n\n<!--\n### 简体中文\n- 注释中的说明\n-->`,
    /exactly one "### 简体中文"/,
  ],
  [
    'duplicate English sections',
    `${english}\n\n${chinese}\n\n${english}`,
    /exactly one "### English"/,
  ],
  [
    'duplicate Chinese sections',
    `${chinese}\n\n${english}\n\n${chinese}`,
    /exactly one "### 简体中文"/,
  ],
  [
    'extra level-three heading',
    `${english}\n\n${chinese}\n\n### Changed\n\n- Another change`,
    /allows only .* as level-three headings/,
  ],
  [
    'English section with only headings and comments',
    `### English\n\n#### Added\n\n<!-- Pending -->\n\n${chinese}`,
    /no release notes under "### English"/,
  ],
  [
    'Chinese section with only headings and comments',
    `${english}\n\n### 简体中文\n\n<!--\n- 注释中的说明\n-->\n\n#### 新增`,
    /no release notes under "### 简体中文"/,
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

test('release notes preserve the requested bilingual section', (t) => {
  const notes = [
    '### English',
    '#### Added',
    '- Improve dictionary lookups  ',
    '<!--\n## [1.1.1] - 2026-12-28\n### English\n-->',
    '### 简体中文',
    '#### 新增',
    '- 改进词典查询',
  ].join('\n\n');
  const result = runReleaseNotes(t, notes);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, `${notes}\n`);
  assert.equal(result.stderr, '');
});
