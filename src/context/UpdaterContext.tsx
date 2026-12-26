import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { ChangelogModal } from '@/components/updates/ChangelogModal';
import { UpdateProgressModal } from '@/components/updates/UpdateProgressModal';
import { useSettings } from '@/context/SettingsContext';
import { recordNotification } from '@/lib/application/notificationCommands';
import { reportError } from '@/lib/errors';
import { notify } from '@/lib/notifications';
import { desktopUpdater } from '@/lib/updater/desktopUpdater';
import {
  INITIAL_UPDATE_STATUS,
  type UpdateDetails,
  type UpdateIPCResponse,
  type UpdateStatus,
} from '@/lib/updater/ipcContract';

interface ChangelogPresentation {
  version: string;
  changelog: string | null;
  loading?: boolean;
  installable?: boolean;
  isPortable?: boolean;
}
interface UpdaterController {
  status: UpdateStatus;
  knownUpdate: UpdateDetails | null;
  downloadStarting: boolean;
  downloadError: string | null;
  availabilityEventId: number;
  checkForUpdate: () => Promise<UpdateStatus>;
  downloadUpdate: () => Promise<UpdateIPCResponse<null>>;
  cancelUpdate: () => Promise<UpdateIPCResponse<null>>;
  installUpdate: () => Promise<void>;
  showAvailableUpdate: (update?: UpdateDetails | null) => void;
}
const UNAVAILABLE_RESPONSE: UpdateIPCResponse<null> = {
  success: false,
  data: null,
  error: 'Updates are unavailable in this environment.',
};
const UpdaterContext = createContext<UpdaterController>({
  status: INITIAL_UPDATE_STATUS,
  knownUpdate: null,
  downloadStarting: false,
  downloadError: null,
  availabilityEventId: 0,
  checkForUpdate: () =>
    Promise.reject(
      new Error(UNAVAILABLE_RESPONSE.error ?? 'Updates unavailable'),
    ),
  downloadUpdate: async () => UNAVAILABLE_RESPONSE,
  cancelUpdate: async () => UNAVAILABLE_RESPONSE,
  installUpdate: async () => undefined,
  showAvailableUpdate: () => undefined,
});

export function UpdaterProvider({ children }: { children: ReactNode }) {
  const settings = useSettings();
  const [status, setStatus] = useState<UpdateStatus>(INITIAL_UPDATE_STATUS);
  const latestStatus = useRef(status);
  const [changelogPresentation, setChangelogPresentation] =
    useState<ChangelogPresentation | null>(null);
  const [progressOpen, setProgressOpen] = useState(false);
  const [downloadStarting, setDownloadStarting] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const downloadAttempt = useRef<{ version?: string; failed: boolean }>({
    failed: false,
  });
  const downloadPromise = useRef<Promise<UpdateIPCResponse<null>> | null>(null);

  const receiveStatus = useCallback((next: UpdateStatus) => {
    if (next.revision <= latestStatus.current.revision)
      return latestStatus.current;
    const previous = latestStatus.current;
    const terminalChanged =
      next.eventId !== previous.eventId ||
      next.status !== previous.status ||
      next.update?.version !== previous.update?.version ||
      next.error !== previous.error;
    latestStatus.current = next;
    setStatus(next);
    if (next.status === 'downloading') {
      downloadAttempt.current = {
        version: next.update?.version,
        failed: false,
      };
      setDownloadError(null);
    }
    const event = next.eventId
      ? { source: 'updater' as const, id: next.eventId }
      : undefined;
    if (terminalChanged && next.status === 'available') {
      void recordNotification({
        id: `update:${next.update.version}`,
        message: `Update v${next.update.version} available`,
        type: 'update',
        action: { type: 'view-update' },
        event,
      });
    } else if (terminalChanged && next.status === 'downloaded' && next.update) {
      void recordNotification({
        id: `update:${next.update.version}`,
        message: `Update v${next.update.version} ready to install`,
        type: 'update',
        action: { type: 'view-update' },
        event,
      });
    } else if (terminalChanged && next.status === 'error' && next.error) {
      void recordNotification({
        id: next.update
          ? `update:${next.update.version}`
          : `update-event:${next.eventId}`,
        message: next.error,
        type: 'error',
        action: next.update ? { type: 'view-update' } : undefined,
        event,
      });
    }
    if (
      ['downloading', 'downloaded', 'error', 'cancelled'].includes(next.status)
    )
      setDownloadStarting(false);
    return next;
  }, []);

  useEffect(() => {
    const api = desktopUpdater();
    if (!api) return;
    let active = true;
    const unsubscribe = api.onUpdateStatus((next) => {
      if (active) receiveStatus(next);
    });
    void api
      .getUpdateStatus()
      .then((next) => {
        if (active) receiveStatus(next);
      })
      .catch((error) => reportError('UpdaterProvider.getStatus', error));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [receiveStatus]);

  useEffect(() => {
    void desktopUpdater()
      ?.setAutoCheck(settings.autoUpdate)
      .catch((error) => reportError('UpdaterProvider.setAutoCheck', error));
  }, [settings.autoUpdate]);

  const checkForUpdate = useCallback(async () => {
    const check = desktopUpdater()?.checkForUpdate;
    if (!check)
      throw new Error(UNAVAILABLE_RESPONSE.error ?? 'Updates unavailable');
    const result = await check();
    if (!result.success || !result.data)
      throw new Error(result.error ?? 'Could not check for updates.');
    return receiveStatus(result.data);
  }, [receiveStatus]);

  const downloadUpdate = useCallback((): Promise<UpdateIPCResponse<null>> => {
    if (downloadPromise.current) return downloadPromise.current;
    const download = desktopUpdater()?.downloadUpdate;
    if (!download) return Promise.resolve(UNAVAILABLE_RESPONSE);
    const update = latestStatus.current.update;
    if (!update?.isPortable) {
      downloadAttempt.current = { version: update?.version, failed: false };
      setDownloadStarting(true);
    }
    setDownloadError(null);
    const reportDownloadFailure = (message: string) => {
      if (
        update?.isPortable ||
        downloadAttempt.current.version !== update?.version
      )
        return;
      downloadAttempt.current.failed = true;
      setDownloadError(message);
    };
    const request = Promise.resolve()
      .then(download)
      .then((result) => {
        if (!result.success)
          reportDownloadFailure(result.error ?? 'Could not start the update.');
        return result;
      })
      .catch((error) => {
        reportError('UpdaterProvider.downloadUpdate', error);
        const result = {
          success: false,
          data: null,
          error: 'Could not start the update.',
        };
        reportDownloadFailure(result.error);
        return result;
      })
      .finally(() => {
        setDownloadStarting(false);
        downloadPromise.current = null;
      });
    downloadPromise.current = request;
    return request;
  }, []);

  const cancelUpdate = useCallback(async () => {
    try {
      const result = await (desktopUpdater()?.cancelUpdate() ??
        UNAVAILABLE_RESPONSE);
      if (!result.success && latestStatus.current.status === 'downloading')
        notify.error(result.error ?? 'Could not cancel the download.');
      return result;
    } catch (error) {
      reportError('UpdaterProvider.cancelUpdate', error);
      const result = {
        success: false,
        data: null,
        error: 'Could not cancel the download.',
      };
      notify.error(result.error);
      return result;
    }
  }, []);
  const installUpdate = useCallback(async () => {
    const api = window.electronAPI;
    if (!api) {
      await desktopUpdater()?.installUpdate();
      return;
    }
    if (!api.beginWindowsHandoff || !api.finishWindowsHandoff) {
      await api.installUpdate();
      return;
    }
    const { stageWindowsHandoff } = await import(
      '@/lib/backup/stageWindowsHandoff'
    );
    await api.installUpdate(await stageWindowsHandoff());
  }, []);
  const showAvailableUpdate = useCallback(
    (update = latestStatus.current.update) => {
      const current = latestStatus.current;
      if (
        update?.status === 'downloaded' ||
        (update &&
          update.version === current.update?.version &&
          (current.status === 'downloading' ||
            (downloadAttempt.current.version === update.version &&
              (downloadPromise.current ||
                downloadAttempt.current.failed ||
                current.status === 'error' ||
                current.status === 'cancelled'))))
      ) {
        setChangelogPresentation(null);
        setProgressOpen(true);
        return;
      }
      if (update?.status !== 'available') return;
      setChangelogPresentation({
        version: update.version,
        changelog: update.changelog,
        loading: update.changelogLoading,
        installable: true,
        isPortable: update.isPortable,
      });
    },
    [],
  );
  // Keep an open update presentation current when its release notes arrive.
  const presentedUpdate = changelogPresentation?.installable
    ? status.update
    : null;
  const presentedVersion =
    presentedUpdate?.version ?? changelogPresentation?.version ?? '';
  const presentedPortable =
    presentedUpdate?.isPortable ?? changelogPresentation?.isPortable;

  const startPresentedDownload = useCallback(async () => {
    if (!changelogPresentation?.installable) return;
    setChangelogPresentation(null);
    const result = await downloadUpdate();
    if (!result.success) {
      const update = latestStatus.current.update;
      notify.error(result.error ?? 'Could not start the update.', {
        history: !(
          latestStatus.current.status === 'error' &&
          latestStatus.current.error === result.error
        ),
        operationId: update ? `update:${update.version}` : undefined,
        historyAction: update ? { type: 'view-update' } : undefined,
      });
    }
  }, [changelogPresentation, downloadUpdate]);
  const retryDownload = async () => {
    const finishingRequest = downloadPromise.current;
    if (finishingRequest) await finishingRequest;
    return downloadUpdate();
  };
  const currentDownloadError =
    downloadAttempt.current.version === status.update?.version
      ? downloadError
      : null;

  return (
    <UpdaterContext.Provider
      value={{
        status,
        knownUpdate: status.update,
        downloadStarting,
        downloadError: currentDownloadError,
        availabilityEventId: status.availabilityEventId,
        checkForUpdate,
        downloadUpdate,
        cancelUpdate,
        installUpdate,
        showAvailableUpdate,
      }}
    >
      {children}
      <ChangelogModal
        open={changelogPresentation !== null}
        onOpenChange={(open) => {
          if (!open) setChangelogPresentation(null);
        }}
        version={presentedVersion}
        changelog={
          presentedUpdate
            ? presentedUpdate.changelog
            : (changelogPresentation?.changelog ?? null)
        }
        loading={
          presentedUpdate
            ? presentedUpdate.changelogLoading
            : changelogPresentation?.loading
        }
        onInstall={
          changelogPresentation?.installable &&
          status.update?.status === 'available'
            ? () => {
                void startPresentedDownload();
              }
            : undefined
        }
        installLabel={
          presentedPortable ? 'Open Download Page' : 'Download Update'
        }
      />
      <UpdateProgressModal
        open={progressOpen}
        version={status.update?.version ?? ''}
        status={status}
        starting={downloadStarting}
        error={currentDownloadError}
        onOpenChange={setProgressOpen}
        onCancel={cancelUpdate}
        onRetry={retryDownload}
        onInstall={installUpdate}
      />
    </UpdaterContext.Provider>
  );
}
export const useUpdater = () => useContext(UpdaterContext);
