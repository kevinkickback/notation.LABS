import { execFile } from 'node:child_process';
import { lstat, mkdir, mkdtemp, rename, rm, rmdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { extname, isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';
import { startVerifiedApp } from './desktopTransition';

const exec = promisify(execFile);
const bundleName = 'Notation Labs.app';
const bundleId = 'com.notationlabs.tauri';
const nativeExecutable = 'Contents/MacOS/notation-labs-tauri';

export async function installMacosTransition(
  archive: string,
  version: string,
  snapshotId: string,
) {
  const uid = process.getuid?.();
  if (
    uid === 0 ||
    process.geteuid?.() !== uid ||
    !isAbsolute(archive) ||
    extname(archive) !== '.zip' ||
    !(await lstat(archive)).isFile() ||
    !/^\d+\.\d+\.\d+$/.test(version)
  ) {
    throw new Error('The macOS transition package is invalid');
  }

  const { stderr } = await exec('/usr/bin/codesign', [
    '--display',
    '--verbose=4',
    process.execPath,
  ]);
  const team = /^TeamIdentifier=([A-Z0-9]{10})$/m.exec(stderr)?.[1];
  if (!team)
    throw new Error('The Electron bridge requires a Developer ID signature');

  const applications = join(homedir(), 'Applications');
  await mkdir(applications, { recursive: true, mode: 0o755 });
  const directory = await lstat(applications);
  if (
    !directory.isDirectory() ||
    directory.uid !== uid ||
    (directory.mode & 0o022) !== 0
  ) {
    throw new Error('The user Applications folder is unavailable');
  }

  const destination = join(applications, 'Notation Labs (Tauri).app');
  const staging = await mkdtemp(join(applications, '.notation-labs-'));
  const candidate = join(staging, bundleName);
  let reserved = false;
  let installed = false;
  try {
    // The system archiver rejects paths that escape the private extraction directory.
    await exec(
      '/usr/bin/tar',
      ['-xf', archive, '-C', staging, '--mac-metadata'],
      {
        timeout: 120_000,
      },
    );
    if (
      !(await lstat(candidate)).isDirectory() ||
      !(await lstat(join(candidate, nativeExecutable))).isFile()
    ) {
      throw new Error('The archive does not contain the expected app bundle');
    }
    await exec(
      '/usr/bin/codesign',
      [
        '--verify',
        '--deep',
        '--strict',
        '-R',
        `anchor apple generic and certificate leaf[subject.OU] = "${team}" and identifier "${bundleId}"`,
        candidate,
      ],
      { timeout: 120_000 },
    );
    const { stdout } = await exec('/usr/bin/plutil', [
      '-extract',
      'CFBundleShortVersionString',
      'raw',
      '-o',
      '-',
      join(candidate, 'Contents/Info.plist'),
    ]);
    if (stdout.trim() !== version) {
      throw new Error(
        'The macOS bundle version does not match the downloaded update',
      );
    }
    await exec(
      '/usr/sbin/spctl',
      ['--assess', '--type', 'execute', candidate],
      { timeout: 120_000 },
    );

    // Reserve a new destination so an existing copy is never overwritten.
    await mkdir(destination);
    reserved = true;
    await rename(candidate, destination);
    installed = true;
    await startVerifiedApp(
      join(destination, nativeExecutable),
      '--verify-macos-transition',
      snapshotId,
    );
  } catch (error) {
    if (installed)
      await rm(destination, { recursive: true }).catch(console.error);
    else if (reserved) await rmdir(destination).catch(console.error);
    throw error;
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(console.error);
  }
}
