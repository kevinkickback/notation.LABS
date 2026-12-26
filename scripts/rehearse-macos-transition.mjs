import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

if (process.platform !== 'darwin')
  throw new Error('Run the rehearsal on macOS.');
const [bundle] = process.argv.slice(2);
if (!bundle) throw new Error('Supply the packaged macOS rehearsal app.');
const app = resolve(bundle);
const id = execFileSync(
  '/usr/bin/plutil',
  [
    '-extract',
    'CFBundleIdentifier',
    'raw',
    '-o',
    '-',
    join(app, 'Contents/Info.plist'),
  ],
  { encoding: 'utf8' },
).trim();
assert.equal(id, 'com.notationlabs.rehearsal');
const snapshotId = 'dd0bb355-8f66-420f-bba5-895112455ca6';
const home = await mkdtemp(join(tmpdir(), 'notation-macos-rehearsal-'));
const installed = join(home, 'Notation Labs (Tauri).app');
const executable = join(installed, 'Contents/MacOS/notation-labs-tauri');

function verify(id, accepted) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ['--verify-macos-transition', id], {
      env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    let output = '';
    let ready = false;
    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error('Timed out waiting for the macOS handoff.'));
    }, 60_000);
    child.on('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.stdout.setEncoding('utf8').on('data', (chunk) => {
      output = (output + chunk).slice(-4096);
      if (output.split('\n').includes(`notation-labs-ready:${id}`)) {
        ready = true;
        child.kill();
      }
    });
    child.on('close', (code) => {
      clearTimeout(timeout);
      if (accepted ? !ready : ready || code !== 1) {
        reject(
          new Error(
            `Unexpected verification result (exit ${code}, ready ${ready})`,
          ),
        );
      } else resolve();
    });
  });
}

try {
  const candidateZip = join(home, 'candidate.zip');
  const staging = join(home, 'staging');
  await mkdir(staging);
  execFileSync('/usr/bin/ditto', [
    '-c',
    '-k',
    '--sequesterRsrc',
    '--keepParent',
    app,
    candidateZip,
  ]);
  execFileSync('/usr/bin/tar', [
    '-xf',
    candidateZip,
    '-C',
    staging,
    '--mac-metadata',
  ]);
  await mkdir(installed);
  await rename(join(staging, basename(app)), installed);
  execFileSync('/usr/bin/codesign', [
    '--verify',
    '--deep',
    '--strict',
    installed,
  ]);

  const transfer = join(
    home,
    'Library/Application Support/notation-labs-tauri-handoff',
  );
  await mkdir(transfer, { recursive: true, mode: 0o700 });
  const archive = join(transfer, 'library.zip');
  execFileSync(
    process.execPath,
    [
      'node_modules/vitest/vitest.mjs',
      'run',
      '--config',
      'config/vitest.config.ts',
      'tests/lib/backup/windowsHandoff.test.ts',
    ],
    {
      env: { ...process.env, NOTATION_MACOS_REHEARSAL_ARCHIVE: archive },
      stdio: 'inherit',
    },
  );
  const original = await readFile(archive);
  await verify('3231e087-ec98-40c3-9aeb-d7a2cdd34ab4', false);
  await writeFile(archive, 'An incomplete transfer');
  await verify(snapshotId, false);
  await writeFile(archive, original);
  await verify(snapshotId, true);
  await verify(snapshotId, true);
  assert.deepEqual(await readFile(archive), original);
  console.log(
    'macOS rejected the wrong snapshot, committed the right one, and verified it again after restart.',
  );
} finally {
  await rm(home, { recursive: true, force: true });
}
