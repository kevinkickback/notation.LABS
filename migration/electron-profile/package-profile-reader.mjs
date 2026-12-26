import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

// The same pinned Chromium storage readers used by Tavern Born. They are
// bundled in the installer, so migration never downloads code at runtime.
const sources = [
  [
    'ccl_chromium_reader',
    '9e02ddf7492c5b98d833a40ece8b46d345be0ba6',
    '8e3bf2ba33ea884de473170757e6ce57749763228960f07fe45a74a9e5222026',
  ],
  [
    'ccl_simplesnappy',
    '3d085230baa8c46cf2090ebba29bf6e8eab31087',
    '0d7558f81dff6b62d6177569fdeaaa8ed9fdeac2c3c473696f34f4dd5c3d6ca7',
  ],
];

const windows = process.platform === 'win32';
const mac = process.platform === 'darwin';
const root = resolve(import.meta.dirname, '../..');
const filename = windows
  ? 'notation-profile-reader.exe'
  : 'notation-profile-reader';
const readerEnvironment = Object.fromEntries(
  Object.entries(process.env).filter(
    ([name]) => !/^(TAURI_SIGNING_|APPLE_|GH_TOKEN$|GITHUB_TOKEN$)/i.test(name),
  ),
);
const run = (program, args, env = readerEnvironment) =>
  execFileSync(program, args, {
    stdio: 'inherit',
    cwd: root,
    env,
  });

export async function packageProfileReader(workspace) {
  const modules = join(workspace, 'modules');
  await mkdir(modules);
  const licenses = [];
  for (const [name, revision, expected] of sources) {
    const archive = join(workspace, `${name}.tar.gz`);
    const extracted = join(workspace, name);
    const url = `https://codeload.github.com/cclgroupltd/${name}/tar.gz/${revision}`;
    run(windows ? 'curl.exe' : 'curl', [
      '--proto',
      '=https',
      '--fail',
      '--location',
      '--retry',
      '3',
      '--max-time',
      '180',
      '--silent',
      '--show-error',
      '--output',
      archive,
      url,
    ]);
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(archive)) hash.update(chunk);
    if (hash.digest('hex') !== expected)
      throw new Error(`${name} archive checksum did not match.`);
    await mkdir(extracted);
    run('tar', ['-xf', archive, '--strip-components', '1', '-C', extracted]);
    await cp(join(extracted, name), join(modules, name), { recursive: true });
    licenses.push(
      '--add-data',
      `${join(extracted, 'LICENSE')}:licenses/${name}`,
    );
  }
  // Avoid importing the unrelated forensic parsers exported by the package root.
  await writeFile(join(modules, 'ccl_chromium_reader', '__init__.py'), '');
  const python =
    process.env.NOTATION_PROFILE_READER_PYTHON ||
    (windows ? 'python' : 'python3');
  const environment = join(workspace, 'venv');
  run(python, ['-m', 'venv', environment]);
  const interpreter = join(
    environment,
    windows ? 'Scripts/python.exe' : 'bin/python',
  );
  run(
    interpreter,
    [
      '-B',
      '-m',
      'unittest',
      'discover',
      '-s',
      import.meta.dirname,
      '-p',
      'test_read_electron_profile.py',
    ],
    { ...readerEnvironment, PYTHONPATH: modules },
  );
  run(interpreter, [
    '-m',
    'pip',
    '--isolated',
    'install',
    '--disable-pip-version-check',
    'pyinstaller==6.19.0',
    'pyinstaller-hooks-contrib==2026.2',
  ]);
  run(interpreter, [
    '-m',
    'PyInstaller',
    '--onefile',
    '--noconfirm',
    '--noupx',
    '--name',
    'notation-profile-reader',
    '--paths',
    modules,
    '--distpath',
    workspace,
    '--workpath',
    join(workspace, 'build'),
    '--specpath',
    workspace,
    ...(mac ? ['--target-arch', 'universal2'] : []),
    ...licenses,
    join(import.meta.dirname, 'read-electron-profile.py'),
  ]);
  return join(workspace, filename);
}

export async function profileReaderWorkspace() {
  const temporary = join(root, '.tmp');
  await mkdir(temporary, { recursive: true });
  return mkdtemp(join(temporary, 'profile-reader-'));
}
