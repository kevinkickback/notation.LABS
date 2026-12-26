import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createReadStream,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeTransitionUpdateMetadata } from './native-release-assets.mjs';

if (process.platform !== 'darwin') {
  throw new Error('Build the macOS transition on macOS.');
}
const root = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(
  readFileSync(join(root, 'package.json'), 'utf8'),
);
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  throw new Error('The macOS transition requires a stable release version.');
}
const target = resolve(
  root,
  process.env.CARGO_TARGET_DIR || 'src-tauri/target',
);
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith('APPLE_')),
);
env.CARGO_TARGET_DIR = target;

function run(file, args) {
  execFileSync(file, args, {
    cwd: root,
    stdio: 'inherit',
    env,
  });
}

function verifyReleaseApp(app, executable) {
  run('/usr/bin/lipo', ['-verify_arch', 'x86_64', 'arm64', executable]);
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
}

const release = join(root, 'release');
const bridge = join(release, 'mac-universal/Notation Labs.app');
if (process.argv[2] === '--verify-bridge') {
  verifyReleaseApp(bridge, join(bridge, 'Contents/MacOS/Notation Labs'));
  run('/usr/bin/xcrun', ['stapler', 'validate', bridge]);
  run('/usr/sbin/spctl', ['--assess', '--type', 'execute', bridge]);
  process.exit(0);
}

run(process.execPath, [
  join(root, 'node_modules/@tauri-apps/cli/tauri.js'),
  'build',
  '--target',
  'universal-apple-darwin',
]);
const bundles = join(target, 'universal-apple-darwin/release/bundle');
const app = join(bundles, 'macos/Notation Labs (Tauri).app');
verifyReleaseApp(app, join(app, 'Contents/MacOS/notation-labs-tauri'));

const disks = readdirSync(join(bundles, 'dmg')).filter((name) =>
  name.endsWith(`_${version}_universal.dmg`),
);
if (disks.length !== 1)
  throw new Error('Expected one universal macOS disk image.');

mkdirSync(release, { recursive: true });
const filename = `Notation-Labs-${version}-Mac-Tauri.zip`;
const archive = join(release, filename);
run('/usr/bin/ditto', [
  '-c',
  '-k',
  '--sequesterRsrc',
  '--keepParent',
  app,
  archive,
]);
copyFileSync(
  join(bundles, 'dmg', disks[0]),
  join(release, `Notation-Labs-${version}-Mac-Tauri.dmg`),
);

const hash = createHash('sha512');
for await (const chunk of createReadStream(archive)) hash.update(chunk);
const sha512 = hash.digest('base64');
const feed = join(release, 'tauri-transition-mac.yml');
writeFileSync(
  feed,
  [
    `version: ${version}`,
    'files:',
    `  - url: ${filename}`,
    `    sha512: ${sha512}`,
    `    size: ${statSync(archive).size}`,
    `path: ${filename}`,
    `sha512: ${sha512}`,
    `releaseDate: '${new Date().toISOString()}'`,
    '',
  ].join('\n'),
);
console.log(archive);
await writeTransitionUpdateMetadata(release, version);
console.log(feed);
