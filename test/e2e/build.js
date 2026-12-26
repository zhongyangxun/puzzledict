import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// Build in a temporary directory to preserve the developer's dist/ and .env.
export default function build() {
  const repo = resolve(import.meta.dirname, '../..');
  const base = resolve(tmpdir());
  const work = mkdtempSync(join(base, 'puzzledict-e2e-'));
  const clean = () => {
    if (
      dirname(work) === base &&
      work.startsWith(join(base, 'puzzledict-e2e-'))
    ) {
      rmSync(work, { recursive: true, force: true, maxRetries: 3 });
    }
  };
  try {
    for (const name of [
      'src',
      'assets/icons',
      '_locales',
      'manifest.json',
      'popup.html',
      'THIRD_PARTY_NOTICES.md',
      'data/high_freq_words.json',
      'data/reverse_index.json',
      'data/word_roots.json',
    ]) {
      cpSync(join(repo, name), join(work, name), { recursive: true });
    }
    execFileSync(
      process.execPath,
      [
        join(repo, 'node_modules/rollup/dist/bin/rollup'),
        '--config',
        join(repo, 'rollup.config.js'),
        '--environment',
        'NODE_ENV:production',
      ],
      {
        cwd: work,
        stdio: 'inherit',
        env: {
          ...process.env,
          REQUEST_SIGNATURE_SECRET: 'e2e-only-dummy',
          FORCE_API: 'false',
          PERF: 'false',
        },
      },
    );
    process.env.E2E_EXTENSION_PATH = join(work, 'dist');
    return clean;
  } catch (error) {
    clean();
    throw error;
  }
}
