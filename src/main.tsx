import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from 'react-error-boundary';
import { Button } from '@/components/ui/button';
import { SettingsProvider } from '@/context/SettingsContext';
import { UpdaterProvider } from '@/context/UpdaterContext';
import { ExistingDesktopLibraryError } from '@/lib/storage/backupImportShared';

import App from './App.tsx';
import { ErrorFallback } from './ErrorFallback.tsx';
import './main.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error(
    'Root element #root not found. Ensure index.html contains <div id="root"></div>.',
  );
}

const root = createRoot(rootElement);

function renderWorkspace() {
  root.render(
    <StrictMode>
      <ErrorBoundary FallbackComponent={ErrorFallback}>
        <SettingsProvider>
          <UpdaterProvider>
            <App />
          </UpdaterProvider>
        </SettingsProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}

async function startTauriWorkspace() {
  const renderProgress = (message: string) =>
    root.render(
      <main className="grid min-h-screen place-content-center p-6 text-center">
        <output>{message}</output>
      </main>,
    );
  renderProgress('Checking for your Electron library…');
  try {
    const {
      cleanupMigratedElectron,
      restoreDesktopHandoff,
      verifyDesktopTransition,
    } = await import('@/lib/backup/restoreWindowsHandoff');
    if (await verifyDesktopTransition()) return;
    await restoreDesktopHandoff(renderProgress);
    const finish = async () => {
      try {
        await cleanupMigratedElectron();
        renderWorkspace();
      } catch (error) {
        console.error('Removing the old Electron installation', error);
        root.render(
          <main className="grid min-h-screen place-content-center gap-4 p-6 text-center">
            <h1 className="text-xl font-bold">Your library is ready</h1>
            <p>
              Electron cleanup didn’t finish. You can retry cleanup or continue
              to Tauri.
            </p>
            <div className="flex justify-center gap-3">
              <Button variant="outline" onClick={renderWorkspace}>
                Continue to Tauri
              </Button>
              <Button
                onClick={() => {
                  renderProgress('Removing Electron…');
                  void finish();
                }}
              >
                Retry removal
              </Button>
            </div>
          </main>,
        );
      }
    };
    await finish();
  } catch (error) {
    const existing = error instanceof ExistingDesktopLibraryError;
    console.error('Desktop library transfer', error);
    root.render(
      <main className="grid min-h-screen place-content-center gap-4 p-6 text-center">
        <h1 className="text-xl font-bold">
          {existing
            ? 'A Tauri library already exists'
            : 'Library transfer paused'}
        </h1>
        <p>
          {existing
            ? 'Your existing library and the Electron backup are still available.'
            : 'Your original Electron library is still available. You can retry the transfer.'}
        </p>
        <Button
          className="justify-self-center"
          onClick={
            existing ? renderWorkspace : () => void startTauriWorkspace()
          }
        >
          {existing ? 'Open existing library' : 'Retry transfer'}
        </Button>
      </main>,
    );
  }
}

if (window.electronAPI?.prepareHandoffOnly) {
  void import('@/lib/backup/stageWindowsHandoff')
    .then(({ stageWindowsHandoff }) => stageWindowsHandoff())
    .catch((error) => {
      console.error('Preparing desktop library transfer', error);
      void window.electronAPI.failWindowsHandoff?.();
    });
} else if (
  '__TAURI_INTERNALS__' in window &&
  /Windows|Linux|Macintosh/i.test(navigator.userAgent)
) {
  void startTauriWorkspace();
} else {
  renderWorkspace();
}
