import { Channel, invoke } from '@tauri-apps/api/core';
import {
  INITIAL_UPDATE_STATUS,
  type UpdateIPCResponse,
  type UpdaterBridge,
  type UpdateState,
  type UpdateStatus,
} from './ipcContract';

type Transport = Pick<
  UpdaterBridge,
  | 'checkForUpdate'
  | 'downloadUpdate'
  | 'cancelUpdate'
  | 'installUpdate'
  | 'getUpdateStatus'
  | 'setAutoCheck'
  | 'onUpdateStatus'
>;

let status: UpdateStatus = INITIAL_UPDATE_STATUS;
let check: Promise<UpdateIPCResponse<UpdateStatus>> | undefined;
let downloading = false;
let startup: ReturnType<typeof setTimeout> | undefined;
let interval: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<(status: UpdateStatus) => void>();
const success = <T>(data: T): UpdateIPCResponse<T> => ({
  success: true,
  data,
  error: null,
});
const failure = <T>(error: string): UpdateIPCResponse<T> => ({
  success: false,
  data: null,
  error,
});
const message = (error: unknown) =>
  typeof error === 'string' ? error : 'Could not complete the update.';

function publish(next: UpdateState) {
  status = {
    ...next,
    revision: status.revision + 1,
    eventId:
      status.status === next.status ? status.eventId : crypto.randomUUID(),
    availabilityEventId:
      status.availabilityEventId + (next.status === 'available' ? 1 : 0),
  };
  for (const listener of listeners) listener(status);
  return status;
}

const native: Transport = {
  checkForUpdate() {
    if (downloading || status.status === 'downloaded')
      return Promise.resolve(success(status));
    if (check) return check;
    const previous = status.update;
    publish({ status: 'checking', update: previous });
    check = invoke<{ version: string; notes: string | null } | null>(
      'check_native_update',
    )
      .then((offer) =>
        success(
          publish(
            offer
              ? {
                  status: 'available',
                  update: {
                    status: 'available',
                    version: offer.version,
                    changelog: offer.notes,
                    changelogLoading: false,
                    isPortable: false,
                  },
                }
              : { status: 'not-available', update: null },
          ),
        ),
      )
      .catch((error) =>
        success(
          publish({ status: 'error', update: previous, error: message(error) }),
        ),
      )
      .finally(() => {
        check = undefined;
      });
    return check;
  },
  async downloadUpdate() {
    const update = status.update;
    if (!update || downloading || check || status.status === 'downloaded')
      return failure('Check for the update before downloading.');
    downloading = true;
    publish({ status: 'downloading', update });
    const started = performance.now();
    const progress = new Channel<{
      transferred: number;
      total: number | null;
    }>();
    progress.onmessage = ({ transferred, total }) => {
      if (!downloading || status.status !== 'downloading' || !total) return;
      publish({
        status: 'downloading',
        update,
        progress: {
          percentage: Math.min(100, (100 * transferred) / total),
          bytesPerSecond:
            transferred / Math.max(1, (performance.now() - started) / 1000),
          transferred,
          total,
        },
      });
    };
    try {
      const ready = await invoke<boolean>('download_native_update', {
        version: update.version,
        progress,
      });
      publish(
        ready
          ? {
              status: 'downloaded',
              update: { ...update, status: 'downloaded' },
            }
          : { status: 'cancelled', update },
      );
      return success(null);
    } catch (error) {
      const detail = message(error);
      publish({ status: 'error', update, error: detail });
      return failure(detail);
    } finally {
      downloading = false;
    }
  },
  async cancelUpdate() {
    const cancelled = await invoke<boolean>('cancel_native_update');
    return cancelled ? success(null) : failure('No download in progress.');
  },
  async installUpdate() {
    if (status.status !== 'downloaded' || !status.update)
      throw new Error('Download the update before installing.');
    await invoke('install_native_update', { version: status.update.version });
  },
  getUpdateStatus() {
    return Promise.resolve(status);
  },
  setAutoCheck(enabled) {
    clearTimeout(startup);
    clearInterval(interval);
    if (enabled) {
      startup = setTimeout(() => void native.checkForUpdate(), 3000);
      interval = setInterval(
        () => void native.checkForUpdate(),
        24 * 60 * 60 * 1000,
      );
    }
    return Promise.resolve();
  },
  onUpdateStatus(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function desktopUpdater(): Transport | undefined {
  return (
    window.electronAPI ?? ('__TAURI_INTERNALS__' in window ? native : undefined)
  );
}
