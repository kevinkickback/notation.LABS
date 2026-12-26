import { DialogProgress } from '@/components/shared/DialogProgress';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useSubmission } from '@/hooks/useSubmission';
import { notify } from '@/lib/notifications';
import type { UpdateStatus } from '@/lib/updater/ipcContract';

interface UpdateProgressModalProps {
  open: boolean;
  version: string;
  onOpenChange: (open: boolean) => void;
  status: UpdateStatus;
  starting?: boolean;
  error?: string | null;
  onCancel: () => Promise<unknown>;
  onRetry: () => Promise<unknown>;
  onInstall: () => Promise<void>;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / k ** i).toFixed(1)} ${sizes[i]}`;
}

type UpdatePhase = 'downloading' | 'downloaded' | 'error' | 'cancelled';

export function UpdateProgressModal({
  open,
  version,
  onOpenChange,
  status,
  starting = false,
  error,
  onCancel: cancelUpdate,
  onRetry: downloadUpdate,
  onInstall: installUpdate,
}: UpdateProgressModalProps) {
  const phase: UpdatePhase =
    status.update?.status === 'downloaded'
      ? 'downloaded'
      : status.status === 'cancelled'
        ? 'cancelled'
        : starting
          ? 'downloading'
          : error || status.status === 'error'
            ? 'error'
            : 'downloading';
  const percentage = status.progress?.percentage;
  const bytesPerSecond = status.progress?.bytesPerSecond ?? 0;
  const total = status.progress?.total ?? 0;
  const transferred = status.progress?.transferred ?? 0;

  const { pending: installing, submit: requestInstall } = useSubmission(
    open,
    version,
  );
  const preparingLibrary =
    installing && !!window.electronAPI?.beginWindowsHandoff;
  const changeOpen = (next: boolean) => {
    if (next || !installing) onOpenChange(next);
  };
  const dismiss = () => changeOpen(false);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-w-[400px]" hideCloseButton>
        <DialogHeader>
          <DialogTitle accented>
            {phase === 'downloading' && `Downloading v${version}...`}
            {phase === 'downloaded' && 'Update Ready'}
            {phase === 'error' && 'Update Failed'}
            {phase === 'cancelled' && 'Download Cancelled'}
          </DialogTitle>
          <DialogDescription>
            {phase === 'downloading' &&
              'You can keep working while the update downloads.'}
            {phase === 'downloaded' &&
              (preparingLibrary
                ? 'Preparing your library for the update…'
                : installing
                  ? 'Restarting to install the update…'
                  : 'Restart the app when you’re ready to install the update.')}
            {phase === 'error' &&
              (error ?? status.error ?? 'An error occurred during download.')}
            {phase === 'cancelled' && 'The download was cancelled.'}
          </DialogDescription>
        </DialogHeader>

        {phase === 'downloading' && (
          <div className="space-y-2">
            <DialogProgress
              label="Update download progress"
              value={percentage}
            />
            {percentage !== undefined && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{percentage.toFixed(0)}%</span>
                <span>
                  {formatBytes(transferred)} / {formatBytes(total)}
                </span>
                <span>{formatBytes(bytesPerSecond)}/s</span>
              </div>
            )}
          </div>
        )}
        <DialogFooter className="flex-wrap">
          <Button
            variant="outline"
            data-dialog-dismiss
            onClick={dismiss}
            disabled={installing}
          >
            {phase === 'downloading'
              ? 'Continue working'
              : phase === 'downloaded'
                ? 'Later'
                : 'Close'}
          </Button>
          {phase === 'downloading' && (
            <Button
              variant="ghost"
              onClick={() => void cancelUpdate()}
              disabled={status.status !== 'downloading'}
            >
              Cancel download
            </Button>
          )}
          {phase === 'downloaded' && (
            <Button
              disabled={installing}
              onClick={() =>
                void requestInstall(installUpdate, {
                  onSuccess: () => {},
                  onError: (error) =>
                    notify.error(
                      typeof error === 'string'
                        ? error
                        : 'Could not restart to install the update.',
                    ),
                })
              }
            >
              {preparingLibrary
                ? 'Preparing library and restarting…'
                : 'Restart and install'}
            </Button>
          )}
          {phase === 'error' && (
            <Button onClick={() => void downloadUpdate()}>Retry</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
