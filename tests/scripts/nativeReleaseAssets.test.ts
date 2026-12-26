// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { assembleRelease } from '../../scripts/native-release-assets.mjs';

const version = '1.10.0';
const prefix = `Notation-Labs-${version}`;
const publicKey = 'fixture updater public key';
const verifySignature = vi.fn();
let root: string;
let native: string;
let output: string;

function assemble(transition = false) {
  return assembleRelease({ version, transition, publicKey, verifySignature, native, output });
}

beforeEach(async () => {
  verifySignature.mockReset();
  root = await mkdtemp(join(tmpdir(), 'notation-native-release-'));
  [native, output] = ['native', 'output'].map((name) => join(root, name));
  await Promise.all([native, output].map((path) => mkdir(path)));
  for (const suffix of ['Win-Tauri.exe', 'Linux-Tauri.AppImage', 'Linux-Tauri.deb', 'Mac-Tauri.app.tar.gz', 'Mac-Tauri.dmg']) {
    const name = `${prefix}-${suffix}`;
    await writeFile(join(native, name), name);
    if (!suffix.endsWith('.dmg')) await writeFile(join(native, `${name}.sig`), 'c2ln');
  }
});

afterEach(async () => {
  await rm(root, { force: true, recursive: true });
});

it('offers Windows and DEB in the Electron feeds and leaves the first AppImage download manual', async () => {
  const inventory = await assemble(true);
  for (const [name, installers] of [
    ['latest.yml', ['Win-Tauri.exe']],
    ['latest-linux.yml', ['Linux-Tauri.deb']],
  ] as const) {
    const feed = JSON.parse(await readFile(join(output, name), 'utf8'));
    const files = await Promise.all(installers.map(async (suffix) => {
      const url = `${prefix}-${suffix}`;
      const bytes = await readFile(join(output, url));
      return { url, size: bytes.length, sha512: createHash('sha512').update(bytes).digest('base64') };
    }));
    expect(feed).toEqual({ version, files, path: files[0].url, sha512: files[0].sha512 });
    expect(inventory.some((line) => line.endsWith(`  ${name}`))).toBe(true);
  }
  expect((await readdir(output)).filter((name) => name.endsWith('.yml')).sort())
    .toEqual(['latest-linux.yml', 'latest.yml']);
  const { platforms } = JSON.parse(await readFile(join(output, 'tauri-updates.json'), 'utf8'));
  expect(platforms['darwin-x86_64-app']).toEqual(platforms['darwin-aarch64-app']);
  expect(platforms['linux-x86_64-deb'].url).toContain(`/v${version}/${prefix}-Linux-Tauri.deb`);
  expect(platforms['linux-x86_64-appimage'].url).toContain(`/v${version}/${prefix}-Linux-Tauri.AppImage`);
  expect(inventory.some((line) => line.endsWith(`  ${prefix}-Linux-Tauri.AppImage`))).toBe(true);
  expect(verifySignature).toHaveBeenCalledTimes(4);
});

it('does not publish Electron feeds or packages for later versions', async () => {
  await writeFile(join(native, 'latest.yml'), 'stale feed');
  await writeFile(join(native, 'Notation-Labs-1.9.0-Win.exe'), 'old installer');
  await assemble();
  const files = await readdir(output);
  expect(files.filter((name) => name.endsWith('.yml'))).toEqual([]);
  expect(files).not.toContain('Notation-Labs-1.9.0-Win.exe');
  expect(files).toContain('tauri-updates.json');
});

it('rejects a failed native signature check before publishing any manifest', async () => {
  verifySignature.mockRejectedValue(new Error('invalid signature'));
  await expect(assemble(true)).rejects.toThrow('invalid signature');
  expect(await readdir(output)).toEqual([]);
});
