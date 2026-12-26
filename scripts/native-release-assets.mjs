import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, lstat, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const nativeFeed = 'tauri-updates.json';
export const releaseSuffixes = {
  windows: '-win-x64-setup.exe',
  windowsPortable: '-win-x64-portable.zip',
  appImage: '-linux-x64.AppImage',
  deb: '-linux-x64.deb',
  macInstaller: '-mac-universal.dmg',
  macUpdate: '-mac-universal.app.tar.gz',
};
const releaseDownloads =
  'https://github.com/kevinkickback/notation.LABS/releases/download';
const platforms = {
  'windows-x86_64-nsis': releaseSuffixes.windows,
  'linux-x86_64-appimage': releaseSuffixes.appImage,
  'linux-x86_64-deb': releaseSuffixes.deb,
  'darwin-aarch64-app': releaseSuffixes.macUpdate,
  'darwin-x86_64-app': releaseSuffixes.macUpdate,
};

export function isStableVersion(version) {
  return (
    typeof version === 'string' &&
    /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/.test(version)
  );
}

export function releaseKey() {
  const key = process.env.NOTATION_UPDATER_PUBLIC_KEY?.trim();
  if (!key || key.length > 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(key)) {
    throw new Error(
      'Configure the Tauri updater public key for release builds.',
    );
  }
  return key;
}

export async function writeTransitionUpdateMetadata(directory, version) {
  if (!process.env.NOTATION_UPDATER_PUBLIC_KEY) return;
  if (!isStableVersion(version))
    throw new Error('A stable transition version is required.');
  releaseKey();
  // The first Tauri build has no successor yet. A current-version feed keeps its
  // normal update check quiet until the first native successor is published.
  await writeFile(
    join(directory, nativeFeed),
    `${JSON.stringify({ version, platforms: {} }, null, 2)}\n`,
  );
}

async function fileInfo(path) {
  const stat = await lstat(path);
  if (!stat.isFile() || !stat.size)
    throw new Error(`Invalid release artifact: ${path}`);
  return stat;
}

async function hashFile(path, algorithm, encoding) {
  const hash = createHash(algorithm);
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest(encoding);
}

async function readSmall(path, limit = 64 * 1024) {
  const info = await fileInfo(path);
  if (info.size > limit) throw new Error(`Oversized release metadata: ${path}`);
  return readFile(path, 'utf8');
}

async function writeElectronFeed(output, name, version, urls) {
  const files = await Promise.all(
    urls.map(async (url) => {
      const path = join(output, url);
      return {
        url,
        size: (await fileInfo(path)).size,
        sha512: await hashFile(path, 'sha512', 'base64'),
      };
    }),
  );
  const [first] = files;
  // JSON is valid YAML. The Electron updater parses this through its YAML reader.
  const feed = { version, files, path: first.url, sha512: first.sha512 };
  await writeFile(join(output, name), `${JSON.stringify(feed, null, 2)}\n`);
}

export async function assembleRelease({
  version,
  transition = false,
  native,
  output,
  verifySignature,
  notes,
}) {
  if (!isStableVersion(version))
    throw new Error('A stable release version is required.');
  const assets = new Map();
  const add = (directory, name) => {
    if (assets.has(name)) throw new Error(`Duplicate release asset: ${name}`);
    assets.set(name, join(directory, name));
  };
  const manifest = { version, notes, platforms: {} };
  const signatures = new Map();
  for (const [platform, suffix] of Object.entries(platforms)) {
    const name = `Notation-Labs-${version}${suffix}`;
    if (!signatures.has(name)) {
      const info = await fileInfo(join(native, name));
      if (info.size > 256 * 1024 * 1024)
        throw new Error(`Update exceeds the download limit: ${name}`);
      const signature = (
        await readSmall(join(native, `${name}.sig`), 4096)
      ).trim();
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(signature))
        throw new Error(`Invalid updater signature: ${name}`);
      await verifySignature(join(native, name), signature);
      signatures.set(name, signature);
      add(native, name);
    }
    manifest.platforms[platform] = {
      url: `${releaseDownloads}/v${version}/${name}`,
      signature: signatures.get(name),
    };
  }
  add(native, `Notation-Labs-${version}${releaseSuffixes.macInstaller}`);
  add(native, `Notation-Labs-${version}${releaseSuffixes.windowsPortable}`);
  for (const path of assets.values()) await fileInfo(path);
  for (const [name, source] of assets)
    await copyFile(source, join(output, name));
  await writeFile(
    join(output, nativeFeed),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  const names = [...assets.keys(), nativeFeed];
  if (transition) {
    const prefix = `Notation-Labs-${version}`;
    const feeds = {
      'latest.yml': [`${prefix}${releaseSuffixes.windows}`],
      // Electron replaces its running AppImage before Tauri can verify the transfer.
      'latest-linux.yml': [`${prefix}${releaseSuffixes.deb}`],
    };
    for (const [name, urls] of Object.entries(feeds)) {
      await writeElectronFeed(output, name, version, urls);
      names.push(name);
    }
  }
  names.sort();
  return Promise.all(
    names.map(
      async (name) =>
        `${await hashFile(join(output, name), 'sha256', 'hex')}  ${name}`,
    ),
  );
}
