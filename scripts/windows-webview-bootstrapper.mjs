import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const bootstrapperUrl = 'https://go.microsoft.com/fwlink/p/?LinkId=2124703';

export async function downloadWebviewBootstrapper(directory) {
  const response = await fetch(bootstrapperUrl, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok || new URL(response.url).protocol !== 'https:') {
    throw new Error('Could not fetch the Microsoft WebView2 bootstrapper.');
  }

  const path = join(directory, 'MicrosoftEdgeWebView2Setup.exe');
  await writeFile(path, Buffer.from(await response.arrayBuffer()));
  const windowsPowerShell = join(
    process.env.SystemRoot,
    'System32/WindowsPowerShell/v1.0',
  );
  execFileSync(
    join(windowsPowerShell, 'powershell.exe'),
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      "$signature = Get-AuthenticodeSignature -LiteralPath $env:NOTATION_WEBVIEW_BOOTSTRAPPER; if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch '(^|, )O=Microsoft Corporation(,|$)') { throw 'WebView2 bootstrapper signature is invalid' }",
    ],
    {
      stdio: 'inherit',
      env: {
        ...process.env,
        PSModulePath: join(windowsPowerShell, 'Modules'),
        NOTATION_WEBVIEW_BOOTSTRAPPER: path,
      },
    },
  );
  return path;
}
