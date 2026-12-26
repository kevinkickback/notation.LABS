import { expect, test } from '@playwright/test';
import type { UpdateStatus } from '../../src/lib/updater/ipcContract';
import { updateDetails, updateSnapshot } from '../helpers/updater';

test('checks, downloads, and installs a native update through the shared controls', async ({ page }) => {
  await page.addInitScript(() => {
    const operations: string[] = [];
    Object.assign(window, { nativeUpdateOperations: operations });
    Object.defineProperty(window, '__TAURI_INTERNALS__', {
      value: {
        transformCallback: () => 1,
        invoke: async (command: string, data?: { version?: string }) => {
          if (command === 'check_native_update') {
            if (operations.includes('check')) throw new Error('Offline');
            operations.push('check');
            return { version: '2.0.0', notes: 'Native update notes' };
          }
          if (command === 'download_native_update') {
            operations.push(`download:${data?.version}`);
            return true;
          }
          if (command === 'install_native_update') {
            if (!operations.includes('blocked-install')) {
              operations.push('blocked-install');
              throw 'Close Notation Labs and reopen it from the app menu before installing this update.';
            }
            operations.push(`install:${data?.version}`);
            return null;
          }
          if (command === 'desktop_transition_verification' || command === 'open_windows_handoff') return null;
          throw new Error(`Unexpected native command: ${command}`);
        },
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Check Now', exact: true }).click();
  await expect(page.getByText('Native update notes', { exact: true })).toBeVisible();
  const recheck = await page.evaluate(async () => {
    const path = '/src/lib/updater/desktopUpdater.ts';
    const { desktopUpdater } = await import(/* @vite-ignore */ path) as typeof import('../../src/lib/updater/desktopUpdater');
    return desktopUpdater()?.checkForUpdate();
  });
  expect(recheck?.data).toMatchObject({
    status: 'error',
    update: { version: '2.0.0', changelog: 'Native update notes' },
  });
  await page.getByRole('button', { name: 'Download Update' }).click();
  await page.getByRole('button', { name: 'Update ready to install', exact: true }).click();
  await page.getByRole('button', { name: 'Restart and install' }).click();
  await expect(page.getByText('Close Notation Labs and reopen it from the app menu before installing this update.')).toBeVisible();
  await page.getByRole('button', { name: 'Restart and install' }).click();
  await expect.poll(() => page.evaluate(() => Reflect.get(window, 'nativeUpdateOperations')))
    .toEqual(expect.arrayContaining(['check', 'download:2.0.0', 'install:2.0.0']));
});

test('keeps newer update state through delayed replies and closing update details', async ({ page }) => {
  const availableUpdate = updateDetails();
  const available = updateSnapshot({ status: 'available', update: availableUpdate }, 2, 1);
  const checking = updateSnapshot({ status: 'checking', update: available.update }, 4, 1);
  const ready = updateSnapshot({ status: 'downloaded', update: updateDetails({ status: 'downloaded' }) }, 6, 1);
  await page.addInitScript(({ checking }) => {
    let listener: ((status: UpdateStatus) => void) | null = null;
    let resolveInitial: ((status: UpdateStatus) => void) | null = null;
    let resolveCheck: ((status: UpdateStatus) => void) | null = null;
    const send = (status: UpdateStatus) => listener?.(status);
    Object.assign(window, { installedUpdates: 0, updateProbe: {
      send,
      resolveInitial: (status: UpdateStatus) => resolveInitial?.(status),
      resolveCheck: (status: UpdateStatus) => resolveCheck?.(status),
    } });
    window.electronAPI = {
      platform: 'win32', versions: { electron: '1', chrome: '1', node: '1' },
      onUpdateStatus: callback => { listener = callback; return () => { listener = null; }; },
      getUpdateStatus: () => new Promise(resolve => { resolveInitial = resolve; }),
      checkForUpdate: () => {
        send(checking);
        return new Promise(resolve => { resolveCheck = status => resolve({ success: true, data: status, error: null }); });
      },
      downloadUpdate: async () => ({ success: true, data: null, error: null }),
      cancelUpdate: async () => ({ success: true, data: null, error: null }),
      installUpdate: async () => { Reflect.set(window, 'installedUpdates', Number(Reflect.get(window, 'installedUpdates')) + 1); },
      setAutoCheck: async () => undefined,
      getAppVersion: async () => '1.8.0',
      getCurrentChangelog: async () => ({ version: '1.8.0', changelog: null }),
      beginBackup: async () => null,
      writeBackupChunk: async () => undefined,
      finishBackup: async () => undefined,
      abortBackup: async () => undefined, getBackupCapacity: async () => null,
    };
  }, { checking });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Settings', exact: true })).toBeVisible();
  const probe = async (action: 'send' | 'resolveInitial' | 'resolveCheck', status: UpdateStatus) => page.evaluate(({ action, status }) => {
    const updateProbe = (window as unknown as { updateProbe: Record<string, (status: UpdateStatus) => void> }).updateProbe;
    updateProbe[action](status);
  }, { action, status });
  await probe('send', available);
  await probe('resolveInitial', updateSnapshot({ status: 'not-available', update: null }, 1));
  await expect(page.getByRole('button', { name: 'Update v2.0.0 available', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Update v2.0.0 available', exact: true }).click();
  const changelog = page.getByRole('dialog', { name: 'Update Available — v2.0.0' });
  await expect(changelog.getByRole('heading')).toContainText('//');
  await expect(changelog.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
  await expect(changelog.getByRole('button', { name: 'Cancel', exact: true })).toBeVisible();
  await changelog.getByRole('button', { name: 'Download Update' }).click();
  await expect(changelog).toBeHidden();
  await probe('send', updateSnapshot({ status: 'downloading', update: availableUpdate, progress: { percentage: 20, transferred: 20, total: 100, bytesPerSecond: 10 } }, 3, 1));
  const download = page.getByRole('button', { name: 'Downloading update · 20%' });
  await download.click();
  const details = page.getByRole('dialog', { name: 'Downloading v2.0.0...' });
  await expect(details.getByRole('heading')).toBeFocused();
  await expect(details.getByRole('progressbar', { name: 'Update download progress' })).toHaveAttribute('value', '20');
  await page.keyboard.press('Shift+Tab');
  await expect(details.getByRole('button', { name: 'Continue working' })).toBeFocused();
  await details.getByRole('button', { name: 'Continue working' }).click();
  await expect(details).toBeHidden();
  await expect(download).toBeFocused();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const settings = page.getByRole('region', { name: 'Settings', exact: true });
  await settings.getByRole('button', { name: 'Check Now', exact: true }).click();
  await probe('send', ready);
  await probe('resolveCheck', available);
  await expect(page.getByText('Up to date', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await probe('send', updateSnapshot({ status: 'error', update: ready.update, error: 'Transient failure' }, 7, 1));
  await page.getByRole('button', { name: 'Update ready to install', exact: true }).click();
  const progress = page.getByRole('dialog', { name: 'Update Ready', exact: true });
  await expect(progress).toBeVisible();
  await progress.getByRole('button', { name: 'Later', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Update ready to install', exact: true })).toBeVisible();
  expect(await page.evaluate(() => Reflect.get(window, 'installedUpdates'))).toBe(0);
  await page.getByRole('button', { name: 'Update ready to install', exact: true }).click();
  await progress.getByRole('button', { name: 'Restart and install' }).click();
  expect(await page.evaluate(() => Reflect.get(window, 'installedUpdates'))).toBe(1);
});

test('restarts Windows only after the automatic library snapshot is saved', async ({ page }) => {
  const ready = updateSnapshot({ status: 'downloaded', update: updateDetails({ status: 'downloaded' }) }, 2, 1);
  await page.addInitScript((status) => {
    const events: string[] = [];
    let resolveSnapshot: (() => void) | undefined;
    Object.assign(window, { migrationEvents: events, finishSnapshot: () => resolveSnapshot?.() });
    window.electronAPI = {
      platform: 'win32', versions: { electron: '1', chrome: '1', node: '1' },
      onUpdateStatus: () => () => {},
      getUpdateStatus: async () => status,
      checkForUpdate: async () => ({ success: true, data: status, error: null }),
      downloadUpdate: async () => ({ success: true, data: null, error: null }),
      cancelUpdate: async () => ({ success: true, data: null, error: null }),
      installUpdate: async (id) => { events.push(`restart:${id}`); },
      setAutoCheck: async () => undefined,
      getAppVersion: async () => '1.9.0',
      getCurrentChangelog: async () => ({ version: '1.9.0', changelog: null }),
      beginBackup: async () => { throw new Error('Unexpected file chooser'); },
      writeBackupChunk: async () => undefined,
      finishBackup: async () => undefined,
      abortBackup: async () => undefined,
      getBackupCapacity: async () => null,
      beginWindowsHandoff: async () => 'dd0bb355-8f66-420f-bba5-895112455ca6',
      finishWindowsHandoff: async () => {
        events.push('snapshot');
        await new Promise<void>((resolve) => { resolveSnapshot = resolve; });
      },
    };
  }, ready);

  await page.goto('/');
  await page.getByRole('button', { name: 'Update ready to install', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Update Ready', exact: true });
  await dialog.getByRole('button', { name: 'Restart and install' }).click();
  const events = () => page.evaluate(() => Reflect.get(window, 'migrationEvents'));
  await expect.poll(events).toEqual(['snapshot']);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Later' })).toBeDisabled();
  await page.evaluate(() => Reflect.get(window, 'finishSnapshot')());
  await expect.poll(events).toEqual(['snapshot', 'restart:dd0bb355-8f66-420f-bba5-895112455ca6']);
});
