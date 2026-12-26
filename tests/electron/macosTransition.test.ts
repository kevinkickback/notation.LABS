// @vitest-environment node
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installMacosTransition } from '../../electron/macosTransition';

const mocks = vi.hoisted(() => ({
  exec: vi.fn(),
  home: '',
  startVerifiedApp: vi.fn(),
}));
vi.mock('node:child_process', () => ({
  execFile: Object.assign(() => {}, {
    [Symbol.for('nodejs.util.promisify.custom')]: mocks.exec,
  }),
}));
vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:os')>()),
  homedir: () => mocks.home,
}));
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    async rename(from: string, to: string) {
      // Windows lacks the POSIX replacement of an empty destination directory.
      if (process.platform === 'win32') await actual.rmdir(to);
      return actual.rename(from, to);
    },
    async lstat(path: string) {
      const stat = await actual.lstat(path);
      if (path !== join(mocks.home, 'Applications')) return stat;
      return {
        ...stat,
        isDirectory: () => stat.isDirectory(),
        uid: process.getuid?.(),
        mode: 0o755,
      };
    },
  };
});
vi.mock('../../electron/desktopTransition', () => ({
  startVerifiedApp: mocks.startVerifiedApp,
}));

const version = '1.10.0';
const snapshotId = 'dd0bb355-8f66-420f-bba5-895112455ca6';
let archive: string;
let source: string;
let applications: string;
let destination: string;

beforeEach(async () => {
  mocks.home = await mkdtemp(join(tmpdir(), 'notation-macos-install-'));
  mocks.exec.mockReset();
  mocks.startVerifiedApp.mockReset();
  archive = join(mocks.home, 'update.zip');
  applications = join(mocks.home, 'Applications');
  source = join(applications, 'Notation Labs.app');
  destination = join(applications, 'Notation Labs (Tauri).app');
  await mkdir(source, { recursive: true });
  await writeFile(join(source, 'legacy'), 'Original Electron app');
  await writeFile(archive, 'Downloaded archive');
  mocks.exec.mockImplementation(async (command: string, args: string[]) => {
    if (command === '/usr/bin/tar') {
      const staged = join(args[3], 'Notation Labs (Tauri).app', 'Contents', 'MacOS');
      await mkdir(staged, { recursive: true });
      await writeFile(join(staged, 'notation-labs-tauri'), 'Native app');
    }
    return { stderr: 'TeamIdentifier=AB12CD34EF\n', stdout: `${version}\n` };
  });
});

afterEach(async () => {
  await rm(mocks.home, { recursive: true, force: true });
});

it('requires the bridge signing team and a matching native snapshot before closing', async () => {
  await installMacosTransition(archive, version, snapshotId);
  expect(mocks.exec).toHaveBeenCalledWith(
    '/usr/bin/codesign',
    expect.arrayContaining([
      'anchor apple generic and certificate leaf[subject.OU] = "AB12CD34EF" and identifier "com.notationlabs.tauri"',
    ]),
    expect.anything(),
  );
  expect(mocks.startVerifiedApp).toHaveBeenCalledWith(
    join(destination, 'Contents/MacOS/notation-labs-tauri'),
    '--verify-macos-transition',
    snapshotId,
  );
  expect(await readFile(join(source, 'legacy'), 'utf8')).toBe('Original Electron app');
});

it('removes a failed native candidate and preserves the Electron app', async () => {
  mocks.startVerifiedApp.mockRejectedValue(new Error('Library verification failed'));
  await expect(installMacosTransition(archive, version, snapshotId)).rejects.toThrow('Library verification failed');
  expect(await readdir(applications)).toEqual(['Notation Labs.app']);
  expect(await readFile(join(source, 'legacy'), 'utf8')).toBe('Original Electron app');
});

it('preserves an existing native app even when another update has been downloaded', async () => {
  await mkdir(destination);
  await writeFile(join(destination, 'existing'), 'Already installed');
  await expect(installMacosTransition(archive, version, snapshotId)).rejects.toThrow();
  expect(mocks.startVerifiedApp).not.toHaveBeenCalled();
  expect(await readFile(join(destination, 'existing'), 'utf8')).toBe('Already installed');
});
