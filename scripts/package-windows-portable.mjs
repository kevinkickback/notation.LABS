import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const license = fileURLToPath(new URL('../LICENSE', import.meta.url));
const executableName = 'Notation Labs Portable.exe';

export function packageWindowsPortable(executable, output) {
  const destination = resolve(output);
  const stage = mkdtempSync(join(dirname(destination), '.portable-'));
  try {
    copyFileSync(executable, join(stage, executableName));
    copyFileSync(license, join(stage, 'LICENSE'));
    writeFileSync(
      join(stage, 'Read me.txt'),
      [
        `Extract this ZIP, then open ${executableName}.`,
        'The app requires the Microsoft Edge WebView2 Runtime.',
        'Close Electron before opening the portable app to transfer an existing library.',
        'The app uses your Windows user profile for saves. Replacing the extracted files keeps your library.',
        'Download future portable updates from https://github.com/kevinkickback/notation.LABS/releases.',
        '',
      ].join('\r\n'),
    );
    const archive = join(stage, 'portable.zip');
    execFileSync(
      'tar.exe',
      ['-a', '-cf', archive, executableName, 'LICENSE', 'Read me.txt'],
      { cwd: stage, stdio: 'inherit' },
    );
    renameSync(archive, destination);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
