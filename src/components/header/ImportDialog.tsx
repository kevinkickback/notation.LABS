import { useEffect, useId, useState } from 'react';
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
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import type { ZipImportProgress } from '@/lib/storage/zipImport';

interface ImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChooseFile: (includeVideos: boolean, includeSettings: boolean) => void;
}

interface ImportProgressModalProps extends ZipImportProgress {
  onCancel: () => void;
}

export function ImportProgressModal({
  phase,
  current,
  total,
  bytesProcessed = 0,
  onCancel,
  warning,
}: ImportProgressModalProps) {
  const isVideoPhase = phase === 'videos' && total !== null && total > 0;

  return (
    <Dialog open>
      <DialogContent
        className="max-w-[400px]"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (phase !== 'committing') onCancel();
        }}
        hideCloseButton
      >
        <DialogHeader>
          <DialogTitle accented>Importing…</DialogTitle>
          <DialogDescription>
            {phase === 'committing'
              ? 'Saving the restored library. Please wait…'
              : phase === 'loading'
                ? 'Reading backup archive…'
                : phase === 'finalizing' || !isVideoPhase
                  ? 'Checking library records…'
                  : `Importing video ${current} of ${total}…`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <DialogProgress
            label="Import progress"
            value={isVideoPhase ? Math.min(current, total) : undefined}
            max={isVideoPhase ? total : 1}
          />
          <p className="text-xs text-muted-foreground">
            {(bytesProcessed / 1024 / 1024).toFixed(1)} MB processed
          </p>
        </div>
        {warning && <p className="text-sm text-muted-foreground">{warning}</p>}
        <DialogFooter>
          <Button
            variant="outline"
            data-dialog-dismiss
            onClick={onCancel}
            disabled={phase === 'committing'}
          >
            Cancel import
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ImportDialog({
  open,
  onOpenChange,
  onChooseFile,
}: ImportDialogProps) {
  const [includeVideos, setIncludeVideos] = useState(true);
  const [includeSettings, setIncludeSettings] = useState(false);
  const includeVideosId = useId();
  const includeSettingsId = useId();

  useEffect(() => {
    if (open) {
      setIncludeVideos(true);
      setIncludeSettings(false);
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[518px]"
        hideCloseButton
        initialFocus="title"
      >
        <DialogHeader>
          <DialogTitle accented>Import Data</DialogTitle>
          <DialogDescription className="sr-only">
            Choose what to include, then select a backup file.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor={includeVideosId} className="text-sm">
                Include demo videos
              </Label>
              <p className="text-xs text-muted-foreground">
                Imports local demo files when present in the backup.
              </p>
            </div>
            <Switch
              id={includeVideosId}
              checked={includeVideos}
              onCheckedChange={setIncludeVideos}
            />
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <Label htmlFor={includeSettingsId} className="text-sm">
                Replace settings
              </Label>
              <p className="text-xs text-muted-foreground">
                Applies settings from the backup and overwrites current
                preferences.
              </p>
            </div>
            <Switch
              id={includeSettingsId}
              checked={includeSettings}
              onCheckedChange={setIncludeSettings}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            data-dialog-dismiss
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button onClick={() => onChooseFile(includeVideos, includeSettings)}>
            Choose backup file
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
