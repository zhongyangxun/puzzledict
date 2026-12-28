import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);

function parseVersion(version, label) {
  if (
    typeof version !== 'string' ||
    !/^(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}$/.test(version)
  ) {
    throw new Error(`${label} must be a three-part Chrome version (X.Y.Z)`);
  }

  const parts = version.split('.').map(Number);
  if (parts.some((part) => part > 65535) || parts.every((part) => part === 0)) {
    throw new Error(
      `${label} must have parts from 0 to 65535 and cannot be 0.0.0`,
    );
  }
  return parts;
}

function compareVersions(left, right) {
  for (const [index, part] of left.entries()) {
    if (part !== right[index]) return part - right[index];
  }
  return 0;
}

function readVersionFile(name) {
  const path = new URL(name, root);
  const source = readFileSync(path, 'utf8');
  return { name, path, source, data: JSON.parse(source) };
}

function versionFields() {
  const files = ['manifest.json', 'package.json', 'package-lock.json'].map(
    readVersionFile,
  );
  const lock = files[2];
  const fields = files.map(({ name, data }) => ({
    label: name,
    location: data,
  }));
  fields.push({
    label: 'package-lock.json packages[""]',
    location: lock.data?.packages?.[''],
  });
  return { files, fields };
}

function checkVersions() {
  const { fields } = versionFields();
  for (const { label, location } of fields)
    parseVersion(location?.version, label);

  const version = fields[0].location.version;
  if (fields.some(({ location }) => location.version !== version)) {
    const versions = fields.map(
      ({ label, location }) => `${label}=${location.version}`,
    );
    throw new Error(`Release versions differ: ${versions.join(', ')}`);
  }
  console.log(`Release version: ${version}`);
}

function writeVersionFile({ source, path, data }, version) {
  const versionLine = /(^  "version":\s*")[^"]+(")/m;
  const rootPackageLine =
    /(^    "": \{\r?\n(?:^      [^\r\n]*\r?\n)*?^      "version":\s*")[^"]+(")/m;
  const replaceVersion = (_, prefix, suffix) => prefix + version + suffix;
  const updated = source
    .replace(versionLine, replaceVersion)
    .replace(rootPackageLine, replaceVersion);
  const expected = JSON.stringify(data);
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const output =
    JSON.stringify(JSON.parse(updated)) === expected
      ? updated
      : (JSON.stringify(data, null, 2) + '\n').replaceAll('\n', newline);
  if (output !== source) writeFileSync(path, output);
}

function syncVersions(version) {
  const target = parseVersion(version, 'Target version');
  const { files, fields } = versionFields();

  for (const { label, location } of fields) {
    const current = parseVersion(location?.version, label);
    if (compareVersions(target, current) < 0) {
      throw new Error(
        `Cannot downgrade ${label} from ${location.version} to ${version}`,
      );
    }
  }

  if (fields.some(({ location }) => location.version !== version)) {
    for (const { location } of fields) location.version = version;
    for (const file of files) writeVersionFile(file, version);
  }
  checkVersions();
}

function releaseNotes(version) {
  parseVersion(version, 'Target version');
  const changelog = readFileSync(
    new URL('CHANGELOG.md', root),
    'utf8',
  ).replaceAll('\r\n', '\n');
  // Keep the offsets into the original text while ignoring commented headings.
  const visibleChangelog = changelog.replace(/<!--[\s\S]*?-->/g, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  );
  const headings = [...visibleChangelog.matchAll(/^ {0,3}##(?:[ \t].*)?$/gm)];
  const prefix = `## [${version}] - `;
  const matches = headings
    .map(([line], index) => ({ line, index }))
    .filter(
      ({ line }) =>
        line.startsWith(prefix) &&
        /^\d{4}-\d{2}-\d{2}$/.test(line.slice(prefix.length)),
    );
  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly one dated changelog section for ${version}`,
    );
  }

  const [{ index }] = matches;
  const start = headings[index].index + headings[index][0].length;
  const end = headings[index + 1]?.index ?? changelog.length;
  const notes = changelog
    .slice(start, end)
    .replace(/^(?:[ \t]*\n)+|(?:\n[ \t]*)+$/g, '');
  const visibleNotes = visibleChangelog.slice(start, end);
  const languageHeadings = [
    ...visibleNotes.matchAll(/^ {0,3}###(?:[ \t].*)?$/gm),
  ];
  for (const language of ['English', '简体中文']) {
    const sections = languageHeadings.filter(
      ([line]) => line.trim() === `### ${language}`,
    );
    if (sections.length !== 1) {
      throw new Error(
        `Changelog section for ${version} must contain exactly one "### ${language}" heading`,
      );
    }
  }
  if (languageHeadings.length !== 2) {
    throw new Error(
      `Changelog section for ${version} allows only "### English" and "### 简体中文" as level-three headings`,
    );
  }

  for (const [index, heading] of languageHeadings.entries()) {
    const sectionStart = heading.index + heading[0].length;
    const sectionEnd =
      languageHeadings[index + 1]?.index ?? visibleNotes.length;
    const content = visibleNotes
      .slice(sectionStart, sectionEnd)
      .replace(/^ {0,3}#{1,6}(?:[ \t].*)?$/gm, '');
    if (!content.trim()) {
      throw new Error(
        `Changelog section for ${version} has no release notes under "${heading[0].trim()}"`,
      );
    }
  }

  process.stdout.write(`${notes}\n`);
}

const [command, ...args] = process.argv.slice(2);
try {
  if (command === 'check' && args.length === 0) checkVersions();
  else if (command === 'version' && args.length === 1) syncVersions(args[0]);
  else if (command === 'notes' && args.length === 1) releaseNotes(args[0]);
  else
    throw new Error('Usage: version.mjs check | version X.Y.Z | notes X.Y.Z');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
