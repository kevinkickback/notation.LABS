import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createReadStream,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeTransitionUpdateMetadata } from './native-release-assets.mjs';

if (process.platform !== 'linux' || process.arch !== 'x64')
  throw new Error('Build the Linux transition on x86-64 Linux.');

const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
);
if (!/^\d+\.\d+\.\d+$/.test(version))
  throw new Error('The Linux transition requires a stable release version.');

const target = resolve(
  root,
  process.env.CARGO_TARGET_DIR || 'src-tauri/target',
);
execFileSync(
  process.execPath,
  [join(root, 'node_modules/@tauri-apps/cli/tauri.js'), 'build'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, CARGO_TARGET_DIR: target },
  },
);

const release = join(root, 'release');
mkdirSync(release, { recursive: true });
const files = [];
for (const [folder, extension] of [
  ['deb', 'deb'],
  ['appimage', 'AppImage'],
]) {
  const filename = `Notation-Labs-${version}-Linux-Tauri.${extension}`;
  const output = join(release, filename);
  copyFileSync(
    join(
      target,
      'release/bundle',
      folder,
      `notation-labs-tauri_${version}_amd64.${extension}`,
    ),
    output,
  );
  const hash = createHash('sha512');
  for await (const chunk of createReadStream(output)) hash.update(chunk);
  files.push({
    filename,
    sha512: hash.digest('base64'),
    size: statSync(output).size,
  });
  console.log(output);
}

const [deb] = files;
const feed = join(release, 'tauri-transition-linux.yml');
writeFileSync(
  feed,
  [
    `version: ${version}`,
    'files:',
    ...files.flatMap(({ filename, sha512, size }) => [
      `  - url: ${filename}`,
      `    sha512: ${sha512}`,
      `    size: ${size}`,
    ]),
    `path: ${deb.filename}`,
    `sha512: ${deb.sha512}`,
    `releaseDate: '${new Date().toISOString()}'`,
    '',
  ].join('\n'),
);
await writeTransitionUpdateMetadata(release, version);
console.log(feed);
