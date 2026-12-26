// @vitest-environment node
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { installLinuxTransition } from '../../electron/linuxTransition';

const { spawn } = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  spawn,
}));

const version = '1.10.0';
const snapshotId = 'dd0bb355-8f66-420f-bba5-895112455ca6';
const nativeName = `Notation-Labs-${version}-Tauri.AppImage`;
let folder: string;
let oldImage: string;
let download: string;

beforeEach(async () => {
  spawn.mockReset();
  folder = await mkdtemp(join(tmpdir(), 'notation-appimage-test-'));
  oldImage = join(folder, 'Electron.AppImage');
  download = join(folder, 'Downloaded.AppImage');
  await Promise.all([
    writeFile(oldImage, 'Electron program'),
    writeFile(download, 'Tauri program'),
  ]);
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

function childProcess() {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    kill: vi.fn(),
    unref: vi.fn(),
  });
  spawn.mockReturnValue(child);
  return child;
}

it('removes the failed candidate and keeps the Electron AppImage available', async () => {
  const child = childProcess();
  const result = expect(
    installLinuxTransition(download, version, snapshotId, oldImage),
  ).rejects.toThrow('could not verify');
  await vi.waitFor(() => expect(spawn).toHaveBeenCalled());
  child.emit('exit', 1);
  await result;
  expect(await readFile(oldImage, 'utf8')).toBe('Electron program');
  expect(await readdir(folder)).not.toContain(nativeName);
});

it('waits for the correct snapshot before completing an AppImage install', async () => {
  const child = childProcess();
  const result = installLinuxTransition(download, version, snapshotId, oldImage);
  await vi.waitFor(() => expect(spawn).toHaveBeenCalled());
  child.stdout.write('notation-labs-ready:unrelated\n');
  expect(child.unref).not.toHaveBeenCalled();
  child.stdout.write(`notation-labs-ready:${snapshotId}\n`);
  await result;
  expect(await readFile(oldImage, 'utf8')).toBe('Electron program');
  expect(await readFile(join(folder, nativeName), 'utf8')).toBe('Tauri program');
});

it('keeps an existing destination available without launching or overwriting it', async () => {
  const destination = join(folder, nativeName);
  await writeFile(destination, 'Existing program');
  await expect(installLinuxTransition(download, version, snapshotId, oldImage)).rejects.toThrow();
  expect(spawn).not.toHaveBeenCalled();
  expect(await readFile(destination, 'utf8')).toBe('Existing program');
  expect(await readFile(oldImage, 'utf8')).toBe('Electron program');
});
