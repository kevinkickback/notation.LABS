import { spawn } from 'node:child_process';

export async function startVerifiedApp(
  executable: string,
  flag: '--verify-linux-transition' | '--verify-macos-transition',
  snapshotId: string,
  env = process.env,
) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(executable, [flag, snapshotId], {
      detached: true,
      stdio: ['ignore', 'pipe', 'ignore'],
      env,
    });
    const timeout = setTimeout(
      () =>
        fail(new Error('Tauri did not finish checking the migrated library')),
      15 * 60 * 1000,
    );
    const fail = (error: Error) => {
      clearTimeout(timeout);
      child.kill();
      reject(error);
    };
    child.once('error', fail);
    child.once('exit', (code) =>
      fail(
        new Error(
          `Tauri could not verify the library transfer (${code ?? 'interrupted'})`,
        ),
      ),
    );
    let tail = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      tail += chunk;
      const lines = tail.split('\n');
      tail = (lines.pop() ?? '').slice(-128);
      if (!lines.includes(`notation-labs-ready:${snapshotId}`)) return;
      clearTimeout(timeout);
      child.removeAllListeners('exit');
      child.stdout.destroy();
      child.unref();
      resolve();
    });
  });
}
