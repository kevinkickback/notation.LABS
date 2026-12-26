import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  createReadStream,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { UUID } from 'builder-util-runtime';
import { writeTransitionUpdateMetadata } from './native-release-assets.mjs';
import { downloadWebviewBootstrapper } from './windows-webview-bootstrapper.mjs';

if (process.platform !== 'win32')
  throw new Error('Windows Setup must be built on Windows.');

const root = fileURLToPath(new URL('../', import.meta.url));
const metadata = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const [, , testAppId, testVersion, ...extra] = process.argv;
if (
  extra.length ||
  (testAppId && !/^com\.notationlabs\.test\.[a-z0-9]+$/.test(testAppId)) ||
  (testVersion && (!testAppId || !/^\d+\.\d+\.\d+$/.test(testVersion)))
)
  throw new Error(
    'An optional test installer must use an isolated com.notationlabs.test.* app ID.',
  );

const nsisNamespace = UUID.parse('50e065bc-3134-11e6-9bab-38c9862bdaf3');
const guid =
  (testAppId ? undefined : metadata.build.nsis.guid) ??
  UUID.v5(testAppId ?? metadata.build.appId, nsisNamespace);
if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(guid))
  throw new Error('Invalid Electron installer registration ID.');

function run(file, args) {
  const child = spawnSync(file, args, { cwd: root, stdio: 'inherit' });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
}
const version = testVersion ?? metadata.version;

run(process.execPath, [
  join(root, 'node_modules/@tauri-apps/cli/tauri.js'),
  'build',
  '--no-bundle',
  '--features',
  'windows-transition',
  '--config',
  join(root, 'src-tauri/tauri.transition.conf.json'),
  ...(testAppId
    ? [
        '--debug',
        '--config',
        JSON.stringify({ identifier: testAppId, version }),
      ]
    : []),
]);

const compiler =
  process.env.MAKENSIS ??
  join(process.env.LOCALAPPDATA, 'tauri/NSIS-3.13/makensis.exe');
const output = join(
  root,
  'release',
  `Notation-Labs-${version}-Win-Transition${testAppId ? '-Test' : ''}.exe`,
);
mkdirSync(join(root, 'release'), { recursive: true });
const workspace = mkdtempSync(join(tmpdir(), 'notation-webview2-'));
try {
  const bootstrapper = await downloadWebviewBootstrapper(workspace);
  run(compiler, [
    `/DOUTPUT_FILE=${output}`,
    `/DNATIVE_FILE=${join(root, 'src-tauri/target', testAppId ? 'debug' : 'release', 'notation-labs-tauri.exe')}`,
    `/DELECTRON_GUID=${guid}`,
    `/DWEBVIEW2_BOOTSTRAPPER=${bootstrapper}`,
    join(root, 'src-tauri/windows/transition.nsi'),
  ]);
} finally {
  rmSync(workspace, { recursive: true, force: true });
}
const hash = createHash('sha512');
for await (const chunk of createReadStream(output)) hash.update(chunk);
const filename = basename(output);
const sha512 = hash.digest('base64');
const manifest = [
  `version: ${version}`,
  'files:',
  `  - url: ${filename}`,
  `    sha512: ${sha512}`,
  `    size: ${statSync(output).size}`,
  `path: ${filename}`,
  `sha512: ${sha512}`,
  `releaseDate: '${new Date().toISOString()}'`,
  '',
].join('\n');
const feed = join(
  root,
  'release',
  testAppId ? 'tauri-transition.test.yml' : 'tauri-transition.yml',
);
writeFileSync(feed, manifest);
console.log(output);
await writeTransitionUpdateMetadata(join(root, 'release'), version);
console.log(feed);
