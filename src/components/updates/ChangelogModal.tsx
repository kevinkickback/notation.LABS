import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ReleaseNotes } from '@/components/updates/ReleaseNotes';
import type { ReleaseHistoryEntry } from '@/lib/updater/releaseHistory';

interface ChangelogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  version: string;
  changelog: string | null;
  loading?: boolean;
  releases?: ReleaseHistoryEntry[];
  onInstall?: () => void;
  installLabel?: string;
}

export function ChangelogModal({
  open,
  onOpenChange,
  version,
  changelog,
  loading = false,
  releases,
  onInstall,
  installLabel = 'Install Now',
}: ChangelogModalProps) {
  const [selectedVersion, setSelectedVersion] = useState<string>();
  const selectedRelease =
    releases?.find(({ version }) => version === selectedVersion) ??
    releases?.[0];
  const viewedVersion = selectedRelease?.version ?? version;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex max-w-[605px] flex-col overflow-hidden"
        hideCloseButton
        initialFocus="title"
        onOpenAutoFocus={() => setSelectedVersion(undefined)}
      >
        <DialogHeader>
          <div className="flex items-start gap-3">
            <DialogTitle accented className="min-w-0 flex-1 wrap-anywhere">
              {onInstall
                ? `Update Available — v${version}`
                : `Changelog — v${viewedVersion}`}
            </DialogTitle>
            {releases && releases.length > 1 && (
              <Select value={viewedVersion} onValueChange={setSelectedVersion}>
                <SelectTrigger
                  aria-label="Release version"
                  size="sm"
                  className="max-w-[55%] shrink-0"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {releases.map((release) => (
                    <SelectItem key={release.version} value={release.version}>
                      {version === release.version
                        ? `v${release.version} (Current)`
                        : `v${release.version}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <DialogDescription>
            {onInstall
              ? 'Review the release notes before updating.'
              : 'Browse release notes by version.'}
          </DialogDescription>
        </DialogHeader>

        <section
          key={viewedVersion}
          aria-label="Release notes"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users can scroll long release notes.
          tabIndex={0}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-md px-1 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ReleaseNotes
            version={viewedVersion}
            changelog={selectedRelease?.notes ?? changelog}
            loading={loading}
          />
        </section>

        <DialogFooter>
          <Button
            data-dialog-dismiss
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {onInstall ? 'Cancel' : 'Close'}
          </Button>
          {onInstall && <Button onClick={onInstall}>{installLabel}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
