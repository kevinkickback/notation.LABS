import {
  ArrowsClockwiseIcon,
  CheckCircleIcon,
  ScrollIcon,
  SpinnerGapIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { ChangelogModal } from '@/components/updates/ChangelogModal';
import { useSettings, useSettingsActions } from '@/context/SettingsContext';
import { useUpdater } from '@/context/UpdaterContext';
import { getAccentAppearance } from '@/lib/accentAppearance';
import { FONT_OPTIONS } from '@/lib/defaults';
import { notify } from '@/lib/notifications';
import type { FontFamily } from '@/lib/types';
import { desktopUpdater } from '@/lib/updater/desktopUpdater';
import { getBundledReleaseHistory } from '@/lib/updater/releaseHistory';

const releaseHistory = getBundledReleaseHistory(__APP_VERSION__);

export function GeneralSettings() {
  const settings = useSettings();
  const artworkBackgroundId = useId();
  const accent = useMemo(
    () => getAccentAppearance(settings.accentColor),
    [settings.accentColor],
  );
  const { setSetting } = useSettingsActions();
  const {
    status: updaterStatus,
    checkForUpdate,
    showAvailableUpdate,
  } = useUpdater();
  const [accentDraft, setAccentDraft] = useState<string>(
    settings.accentColor || '#3b82f6',
  );
  const [failedCheckRevision, setFailedCheckRevision] = useState<number | null>(
    null,
  );
  const [changelogOpen, setChangelogOpen] = useState(false);
  const checkFailed =
    failedCheckRevision !== null &&
    failedCheckRevision >= updaterStatus.revision;
  const updateChecking = updaterStatus.status === 'checking';
  const updateStatus = checkFailed
    ? 'error'
    : updaterStatus.status === 'not-available'
      ? 'up-to-date'
      : updaterStatus.status === 'available' || updaterStatus.status === 'error'
        ? updaterStatus.status
        : 'idle';

  useEffect(() => {
    setAccentDraft(settings.accentColor || '#3b82f6');
  }, [settings.accentColor]);

  const handleCheckForUpdate = async () => {
    setFailedCheckRevision(null);
    try {
      const status = await checkForUpdate();
      if (status.status === 'available') {
        showAvailableUpdate(status.update);
        return;
      }

      if (status.status === 'error') {
        notify.error(status.error || 'Could not check for updates.', {
          history: false,
        });
        return;
      }
    } catch {
      setFailedCheckRevision(updaterStatus.revision);
      notify.error('Could not check for updates. Please try again.');
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <h4 className="font-semibold">Appearance</h4>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>Accent Color</Label>
              <p className="text-sm text-muted-foreground">
                Accent for buttons, logo, highlights
              </p>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={accent.background}
                onChange={(e) => {
                  void setSetting('accentColor', e.target.value);
                }}
                className="w-10 h-10 rounded border border-border shadow-sm cursor-pointer"
                aria-label="Accent color picker"
              />
              <input
                type="text"
                value={accentDraft}
                onChange={(e) => {
                  const value = e.target.value;
                  setAccentDraft(value);
                  if (CSS.supports('color', value)) {
                    void setSetting('accentColor', value);
                  }
                }}
                className="text-xs font-mono w-[4.2rem] bg-transparent border-b border-dashed border-muted-foreground/40 focus:outline-none focus:border-accent-text"
                aria-label="Accent color hex"
              />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label>Theme</Label>
              <p className="text-sm text-muted-foreground">
                Choose between light and dark mode
              </p>
            </div>
            <Select
              value={settings.colorTheme}
              onValueChange={(v) => {
                void setSetting('colorTheme', v as 'light' | 'dark');
              }}
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dark">Dark</SelectItem>
                <SelectItem value="light">Light</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label htmlFor={artworkBackgroundId}>Artwork Background</Label>
              <p
                id={`${artworkBackgroundId}-description`}
                className="text-sm text-muted-foreground"
              >
                Show game and character artwork behind library pages.
              </p>
            </div>
            <Switch
              id={artworkBackgroundId}
              aria-describedby={`${artworkBackgroundId}-description`}
              checked={settings.showArtworkBackground ?? true}
              onCheckedChange={(checked) => {
                void setSetting('showArtworkBackground', checked);
              }}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label>Font</Label>
              <p className="text-sm text-muted-foreground">
                Choose the app font family
              </p>
            </div>
            <Select
              value={settings.fontFamily}
              onValueChange={(v) => {
                const font = v as FontFamily;
                void setSetting('fontFamily', font);
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FONT_OPTIONS.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                    style={{ fontFamily: opt.style }}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <div>
              <Label>Character Card Orientation</Label>
              <p className="text-sm text-muted-foreground">
                Default aspect ratio for character portrait cards
              </p>
            </div>
            <Select
              value={settings.characterCardOrientation ?? 'landscape'}
              onValueChange={(v) =>
                void setSetting(
                  'characterCardOrientation',
                  v as 'landscape' | 'portrait',
                )
              }
            >
              <SelectTrigger className="w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="landscape">Landscape</SelectItem>
                <SelectItem value="portrait">Portrait</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
      <Card>
        <h4 className="font-semibold">Updates</h4>
        <CardContent className="space-y-4">
          {desktopUpdater() && (
            <>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Auto-Update</Label>
                  <p className="text-sm text-muted-foreground">
                    Check for updates automatically on launch
                  </p>
                </div>
                <Switch
                  checked={settings.autoUpdate ?? true}
                  onCheckedChange={(v) => {
                    void setSetting('autoUpdate', v);
                    notify.success(
                      v ? 'Auto-update enabled' : 'Auto-update disabled',
                    );
                  }}
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <Label>Check for Updates</Label>
                  <p className="text-sm text-muted-foreground">
                    {updateStatus === 'up-to-date' && (
                      <span className="inline-flex items-center gap-1 text-success">
                        <CheckCircleIcon size={14} weight="fill" /> Up to date
                      </span>
                    )}
                    {updateStatus === 'error' && (
                      <span className="inline-flex items-center gap-1 text-destructive">
                        <WarningCircleIcon size={14} weight="fill" /> Check
                        failed
                      </span>
                    )}
                    {updateStatus === 'available' && updaterStatus.update && (
                      <span className="text-accent-text">
                        v{updaterStatus.update.version} available
                      </span>
                    )}
                    {updateStatus === 'idle' &&
                      'Manually check for a new version'}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleCheckForUpdate}
                  disabled={updateChecking}
                >
                  {updateChecking ? (
                    <SpinnerGapIcon size={16} className="animate-spin mr-1" />
                  ) : (
                    <ArrowsClockwiseIcon size={16} className="mr-1" />
                  )}
                  {updateChecking ? 'Checking...' : 'Check Now'}
                </Button>
              </div>
            </>
          )}
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Release notes</p>
              <p className="text-sm text-muted-foreground">
                Browse changes by version.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setChangelogOpen(true)}
            >
              <ScrollIcon size={16} />
              Changelog (v{__APP_VERSION__})
            </Button>
          </div>
        </CardContent>
      </Card>
      <ChangelogModal
        open={changelogOpen}
        onOpenChange={setChangelogOpen}
        version={__APP_VERSION__}
        changelog={null}
        releases={releaseHistory}
      />
      <Card>
        <h4 className="font-semibold">Behavior</h4>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <Label>Confirm Before Delete</Label>
              <p className="text-sm text-muted-foreground">
                Show a confirmation dialog before deleting items
              </p>
            </div>
            <Switch
              checked={settings.confirmBeforeDelete ?? true}
              onCheckedChange={(v) => {
                void setSetting('confirmBeforeDelete', v);
                notify.success(
                  v
                    ? 'Delete confirmation enabled'
                    : 'Delete confirmation disabled',
                );
              }}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
