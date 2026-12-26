import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { UUID } from 'builder-util-runtime';
import {
  packageProfileReader,
  profileReaderWorkspace,
} from '../migration/electron-profile/package-profile-reader.mjs';
import {
  isStableVersion,
  releaseKey,
  releaseSuffixes,
} from './native-release-assets.mjs';
import { packageWindowsPortable } from './package-windows-portable.mjs';
import { downloadWebviewBootstrapper } from './windows-webview-bootstrapper.mjs';

const root = resolve(import.meta.dirname, '..');
const key = releaseKey();
const metadata = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const { version } = metadata;
if (!isStableVersion(version))
  throw new Error('A stable release version is required.');
if (
  !process.env.TAURI_SIGNING_PRIVATE_KEY &&
  !process.env.TAURI_SIGNING_PRIVATE_KEY_PATH
) {
  throw new Error(
    'Configure the protected Tauri signing key for native release builds.',
  );
}
const target = resolve(
  root,
  process.env.CARGO_TARGET_DIR || 'src-tauri/target',
);
const env = {
  ...process.env,
  CARGO_TARGET_DIR: target,
  NOTATION_UPDATER_PUBLIC_KEY: key,
};
const readerWorkspace = await profileReaderWorkspace();
try {
  env.NOTATION_PROFILE_READER = await packageProfileReader(readerWorkspace);
  await buildRelease();
} finally {
  rmSync(readerWorkspace, { force: true, recursive: true });
}

async function buildRelease() {
  const out = resolve(
    root,
    process.env.NOTATION_NATIVE_OUTPUT || 'release/native',
  );
  const cli = join(root, 'node_modules/@tauri-apps/cli/tauri.js');
  const prefix = `Notation-Labs-${version}`;
  mkdirSync(out, { recursive: true });
  const run = (file, args, cwd = root) =>
    execFileSync(file, args, { cwd, env, stdio: 'inherit' });
  const tauri = (...args) => run(process.execPath, [cli, ...args]);
  const signed = [];
  function collect(source, suffix, sign = true) {
    const file = join(out, prefix + suffix);
    copyFileSync(source, file);
    if (sign) signed.push(file);
  }

  if (process.platform === 'win32' && process.arch === 'x64') {
    // Use the same namespace and GUID as the transition installer.
    const appGuid =
      metadata.build.nsis.guid ??
      UUID.v5(
        metadata.build.appId,
        UUID.parse('50e065bc-3134-11e6-9bab-38c9862bdaf3'),
      );
    tauri(
      'build',
      '--no-bundle',
      '--features',
      'windows-transition',
      '--config',
      join(root, 'src-tauri/tauri.transition.conf.json'),
    );
    const cachedNsis = join(
      process.env.LOCALAPPDATA,
      'tauri/NSIS-3.13/makensis.exe',
    );
    const systemNsis = join(
      process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)',
      'NSIS/makensis.exe',
    );
    const compiler =
      process.env.MAKENSIS ||
      [cachedNsis, systemNsis].find(existsSync) ||
      'makensis';
    const file = join(out, `${prefix}${releaseSuffixes.windows}`);
    const executable = join(target, 'release/notation-labs-tauri.exe');
    const bootstrapper = await downloadWebviewBootstrapper(readerWorkspace);
    run(compiler, [
      `/DOUTPUT_FILE=${file}`,
      `/DNATIVE_FILE=${executable}`,
      `/DELECTRON_GUID=${appGuid}`,
      `/DWEBVIEW2_BOOTSTRAPPER=${bootstrapper}`,
      `/DAPP_VERSION=${version}`,
      join(root, 'src-tauri/windows/successor.nsi'),
    ]);
    signed.push(file);
    packageWindowsPortable(
      executable,
      join(out, `${prefix}${releaseSuffixes.windowsPortable}`),
    );
  } else if (process.platform === 'linux' && process.arch === 'x64') {
    tauri('build');
    const bundles = join(target, 'release/bundle');
    collect(
      join(bundles, 'deb', `notation-labs-tauri_${version}_amd64.deb`),
      releaseSuffixes.deb,
    );
    collect(
      join(
        bundles,
        'appimage',
        `notation-labs-tauri_${version}_amd64.AppImage`,
      ),
      releaseSuffixes.appImage,
    );
  } else if (process.platform === 'darwin') {
    // Keep the release ad-hoc even if the shell has Apple credentials.
    for (const name of Object.keys(env)) {
      if (name.startsWith('APPLE_')) delete env[name];
    }
    env.TAURI_SIGNING_PRIVATE_KEY ||= readFileSync(
      env.TAURI_SIGNING_PRIVATE_KEY_PATH,
      'utf8',
    ).trim();
    tauri(
      'build',
      '--target',
      'universal-apple-darwin',
      '--config',
      JSON.stringify({
        bundle: {
          createUpdaterArtifacts: true,
          macOS: { signingIdentity: '-' },
        },
        plugins: { updater: { pubkey: key } },
      }),
    );
    const bundles = join(target, 'universal-apple-darwin/release/bundle');
    const app = join(bundles, 'macos/Notation Labs (Tauri).app');
    run('/usr/bin/lipo', [
      join(app, 'Contents/MacOS/notation-labs-tauri'),
      '-verify_arch',
      'x86_64',
      'arm64',
    ]);
    run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
    const disks = readdirSync(join(bundles, 'dmg')).filter((file) =>
      file.endsWith(`_${version}_universal.dmg`),
    );
    if (disks.length !== 1)
      throw new Error('Expected one universal macOS disk image.');
    collect(
      join(bundles, 'dmg', disks[0]),
      releaseSuffixes.macInstaller,
      false,
    );
    collect(
      join(bundles, 'macos/Notation Labs (Tauri).app.tar.gz'),
      releaseSuffixes.macUpdate,
    );
  } else {
    throw new Error('Build on Windows x64, Linux x64, or macOS.');
  }

  for (const file of signed) {
    rmSync(`${file}.sig`, { force: true });
    // Let the supported signer read the key directly from its environment.
    tauri('signer', 'sign', '--app-version', version, file);
  }
}
