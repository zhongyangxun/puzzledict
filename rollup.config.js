import { readFileSync, rmSync } from 'fs';

import replace from '@rollup/plugin-replace';
import terser from '@rollup/plugin-terser';
import dotenv from 'dotenv';
import copy from 'rollup-plugin-copy';

import { htmlPlugin, injectTokens } from './rollup/html-plugin.js';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';
const isPerf = process.env.PERF === 'true';

const terserPlugin =
  isProd && !isPerf
    ? terser({
        compress: {
          drop_console: ['log', 'info'],
        },
      })
    : null;

function cleanPlugin(dir) {
  let cleaned = false;
  return {
    name: 'clean',
    buildStart() {
      if (!cleaned) {
        rmSync(dir, { recursive: true, force: true });
        console.log(`clean-plugin: cleaned ${dir}`);
        cleaned = true;
      }
    },
  };
}

function watchFilesPlugin(files) {
  return {
    name: 'watch-files',
    buildStart() {
      for (const file of files) {
        this.addWatchFile(file);
        console.log(`watch-files: ${file} added`);
      }
    },
  };
}

function envReplacements(entries) {
  return Object.fromEntries(
    entries.map(([key, fallback = '']) => [
      `process.env.${key}`,
      JSON.stringify(process.env[key] ?? fallback),
    ]),
  );
}

export default [
  {
    input: 'src/content/index.js',
    output: {
      file: 'dist/content.js',
      format: 'iife',
      sourcemap: !isProd,
    },
    plugins: [htmlPlugin(), cleanPlugin('dist'), terserPlugin],
  },
  {
    input: 'src/background/index.js',
    output: {
      file: 'dist/background.js',
      format: 'es',
      sourcemap: !isProd,
    },
    plugins: [
      copy({
        targets: [
          {
            src: 'manifest.json',
            dest: 'dist',
          },
          {
            src: '_locales',
            dest: 'dist',
          },
          {
            src: 'popup.html',
            dest: 'dist',
            transform: (contents) => {
              const { version } = JSON.parse(
                readFileSync('manifest.json', 'utf8'),
              );
              const popupVersion = version.split('.').slice(0, 2).join('.');
              const html = contents
                .toString()
                .replace('__EXTENSION_VERSION__', () => popupVersion);
              return html.replace(
                /(<style>)([\s\S]*?)(<\/style>)/g,
                (_, open, css, close) => open + injectTokens(css) + close,
              );
            },
          },
          // JSON 数据压缩复制（去掉缩进和空白）
          {
            src: [
              'data/high_freq_words.json',
              'data/reverse_index.json',
              'data/word_roots.json',
            ],
            dest: 'dist/data',
            transform: (contents) => JSON.stringify(JSON.parse(contents)),
          },
          // 图标复制
          {
            src: 'assets/icons/*.png',
            dest: 'dist/icons',
          },
          // 第三方声明复制
          {
            src: 'THIRD_PARTY_NOTICES.md',
            dest: 'dist',
          },
        ],
        hook: 'buildStart',
      }),
      replace({
        ...envReplacements([
          ['NODE_ENV'],
          ['REQUEST_SIGNATURE_SECRET'],
          ['FORCE_API'],
          ['PERF'],
        ]),
        // 防止变量被替换
        preventAssignment: true,
      }),
      terserPlugin,
      watchFilesPlugin([
        'manifest.json',
        'popup.html',
        'src/shared/tokens.css',
      ]),
    ],
  },
];
