import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { assembleRelease, releaseKey } from './native-release-assets.mjs';

const [version, native, output, inventory, releaseNotes, mode] =
  process.argv.slice(2);
if (!inventory || (mode && mode !== '--transition'))
  throw new Error(
    'Supply the version, package directory, output, inventory, notes, and optional --transition.',
  );
await mkdir(output, { recursive: true });
const key = releaseKey();
const scratch = await mkdtemp(join(tmpdir(), 'notation-release-signatures-'));
try {
  const pub = join(scratch, 'updater.pub');
  const sig = join(scratch, 'updater.sig');
  await writeFile(pub, Buffer.from(key, 'base64'));
  const digests = await assembleRelease({
    version,
    transition: mode === '--transition',
    publicKey: key,
    native,
    output,
    notes: releaseNotes ? await readFile(releaseNotes, 'utf8') : undefined,
    async verifySignature(file, signature) {
      const raw = Buffer.from(signature, 'base64');
      await writeFile(sig, raw);
      execFileSync('minisign', ['-Vm', file, '-p', pub, '-x', sig, '-q']);
      const comment = raw.toString('utf8').split(/\r?\n/)[2]?.split('\t');
      if (
        comment?.[1] !== `file:${basename(file)}` ||
        comment[2] !== `version:${version}`
      ) {
        throw new Error(
          `The updater signature does not identify this release artifact: ${basename(file)}`,
        );
      }
    },
  });
  await writeFile(inventory, `${digests.join('\n')}\n`);
} finally {
  await rm(scratch, { recursive: true, force: true });
}
