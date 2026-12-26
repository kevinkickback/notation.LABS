import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import {
  chmod,
  copyFile,
  link,
  lstat,
  mkdtemp,
  rmdir,
  unlink,
} from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';
import { promisify } from 'node:util';

import { startVerifiedApp } from './desktopTransition';

const exec = promisify(execFile);
const packageName = 'notation-labs-tauri';
const installedBinary = `/usr/bin/${packageName}`;

function desktopEnvironment() {
  const env = { ...process.env };
  for (const name of [
    'APPIMAGE',
    'APPDIR',
    'OWD',
    'LD_LIBRARY_PATH',
    'LD_PRELOAD',
  ])
    delete env[name];
  return env;
}

export async function installLinuxTransition(
  installer: string,
  version: string,
  snapshotId: string,
  currentImage = process.env.APPIMAGE,
): Promise<void> {
  if (
    process.getuid?.() === 0 ||
    !isAbsolute(installer) ||
    !(await lstat(installer)).isFile() ||
    !/^\d+\.\d+\.\d+$/.test(version)
  )
    throw new Error(
      'The Linux transition package is invalid for this desktop session',
    );

  if (currentImage) {
    if (
      !isAbsolute(currentImage) ||
      extname(installer).toLowerCase() !== '.appimage'
    )
      throw new Error('An AppImage update is required for this installation');
    const folder = dirname(currentImage);
    const destination = join(folder, `Notation-Labs-${version}-Tauri.AppImage`);
    if (destination === currentImage)
      throw new Error(
        'The existing AppImage cannot be replaced by the transfer',
      );
    const staging = await mkdtemp(join(folder, '.notation-labs-'));
    const temporary = join(staging, basename(destination));
    let placed = false;
    try {
      await copyFile(installer, temporary, constants.COPYFILE_EXCL);
      await chmod(temporary, 0o600);
      await link(temporary, destination).catch(
        (error: NodeJS.ErrnoException) => {
          // Removable filesystems can support AppImages without supporting hard links.
          if (!['EPERM', 'ENOTSUP', 'EOPNOTSUPP'].includes(error.code ?? ''))
            throw error;
          return copyFile(temporary, destination, constants.COPYFILE_EXCL);
        },
      );
      placed = true;
      await chmod(destination, 0o755);
      await startVerifiedApp(
        destination,
        '--verify-linux-transition',
        snapshotId,
        desktopEnvironment(),
      );
    } catch (error) {
      if (placed) await unlink(destination).catch(console.error);
      throw error;
    } finally {
      await unlink(temporary).catch(() => {});
      await rmdir(staging).catch(console.error);
    }
    return;
  }

  if (extname(installer) !== '.deb')
    throw new Error('A Debian update is required for this installation');
  const options = { env: desktopEnvironment() };
  const candidate = await exec(
    '/usr/bin/dpkg-deb',
    ['--field', installer, 'Package', 'Version'],
    options,
  );
  const fields = candidate.stdout.trim().split('\n');
  if (!fields.includes(`Package: ${packageName}`))
    throw new Error(
      'The update would replace the Electron package instead of keeping it available',
    );
  if (!fields.includes(`Version: ${version}`))
    throw new Error(
      'The Debian package version does not match the downloaded update',
    );
  await exec(
    '/usr/bin/pkexec',
    [
      '/usr/bin/apt-get',
      '--no-remove',
      '--reinstall',
      '-y',
      'install',
      installer,
    ],
    options,
  );
  const installed = await exec(
    '/usr/bin/dpkg-query',
    ['-W', `-f=\${Status}\\n\${Version}`, packageName],
    options,
  );
  if (installed.stdout !== `install ok installed\n${version}`)
    throw new Error('The requested Tauri package was not configured');
  await startVerifiedApp(
    installedBinary,
    '--verify-linux-transition',
    snapshotId,
    desktopEnvironment(),
  );
}
