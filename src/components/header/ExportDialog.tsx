import { CaretDownIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useEffect, useId, useMemo, useState } from 'react';
import { DialogProgress } from '@/components/shared/DialogProgress';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { loadBackupSelectionData } from '@/lib/application/backupCommands';
import type { BackupExportProgress } from '@/lib/backup/exportContract';
import { compareEntityNames } from '@/lib/entitySorting';
import { reportError } from '@/lib/errors';
import { notify } from '@/lib/notifications';
import { getLocalVideoId } from '@/lib/storage/indexedDbStorage';
import {
  createExportSelection,
  getExportCheckState,
  getSelectedExportRecords,
  toggleExportNode,
} from './exportSelection';

interface ExportProgressModalProps extends BackupExportProgress {
  onCancel: () => void;
}
export function ExportProgressModal({
  current,
  total,
  phase,
  bytesWritten,
  onCancel,
  warning,
}: ExportProgressModalProps) {
  return (
    <Dialog open>
      <DialogContent
        className="max-w-[400px]"
        hideCloseButton
        onPointerDownOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (phase !== 'committing') onCancel();
        }}
      >
        <DialogHeader>
          <DialogTitle accented>Exporting library</DialogTitle>
          <DialogDescription>
            {phase === 'committing'
              ? 'Saving completed backup…'
              : phase === 'finalizing'
                ? 'Finishing backup…'
                : phase === 'preparing' || total === 0
                  ? total
                    ? `Preparing library: ${current} of ${total}…`
                    : 'Preparing export…'
                  : `Saving video ${Math.min(current + 1, total)} of ${total}…`}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <DialogProgress
            label="Export progress"
            max={total || 1}
            value={total > 0 ? Math.min(current, total) : undefined}
          />
          <p className="text-xs text-muted-foreground">
            {(bytesWritten / 1024 / 1024).toFixed(1)} MB written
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
            Cancel export
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface ExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExport: (
    includeVideos: boolean,
    filter: { gameIds: string[]; characterIds: string[]; comboIds: string[] },
  ) => void;
}

function formatCount(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

function ExportSelectionRow({
  kind,
  name,
  checked,
  onCheck,
  details,
  branch,
}: {
  kind: 'game' | 'character' | 'combo';
  name: string;
  checked: boolean | 'indeterminate';
  onCheck: () => void;
  details?: string;
  branch?: { expanded: boolean; toggle: () => void };
}) {
  const checkboxId = useId();
  return (
    <div className="grid min-h-8 min-w-0 grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-1 rounded-sm px-1 hover:bg-accent/15 focus-within:bg-accent/15">
      {branch ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-6 text-muted-foreground"
          aria-label={`${branch.expanded ? 'Collapse' : 'Expand'} ${name}`}
          aria-expanded={branch.expanded}
          onClick={branch.toggle}
        >
          {branch.expanded ? <CaretDownIcon /> : <CaretRightIcon />}
        </Button>
      ) : (
        <span />
      )}
      <Label
        htmlFor={checkboxId}
        className="min-w-0 cursor-pointer gap-2 py-1.5 text-sm"
      >
        <Checkbox
          id={checkboxId}
          aria-label={`Include ${kind} ${name}`}
          checked={checked}
          onCheckedChange={onCheck}
          className="data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground data-[state=indeterminate]:[&_svg]:hidden data-[state=indeterminate]:[&>[data-state]]:after:h-0.5 data-[state=indeterminate]:[&>[data-state]]:after:w-2 data-[state=indeterminate]:[&>[data-state]]:after:bg-current"
        />
        <span
          className={
            kind === 'game'
              ? 'min-w-0 break-words font-semibold'
              : 'min-w-0 break-words font-normal'
          }
        >
          {name}
        </span>
      </Label>
      {details && (
        <span className="whitespace-nowrap pe-1 text-xs text-muted-foreground">
          {details}
        </span>
      )}
    </div>
  );
}

export function ExportDialog({
  open,
  onOpenChange,
  onExport,
}: ExportDialogProps) {
  const [selection, setSelection] = useState(() =>
    createExportSelection({
      games: [],
      characters: [],
      combos: [],
    }),
  );
  const { records: data, charactersByGame, combosByCharacter } = selection;
  const selectedRecords = useMemo(
    () => getSelectedExportRecords(selection),
    [selection],
  );
  const [expandedGames, setExpandedGames] = useState<Set<string>>(new Set());
  const [expandedCharacters, setExpandedCharacters] = useState<Set<string>>(
    new Set(),
  );
  const [includeVideos, setIncludeVideos] = useState(false);
  const [hasLocalVideos, setHasLocalVideos] = useState(false);
  const [loading, setLoading] = useState(true);
  const includeVideosId = useId();

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setExpandedGames(new Set());
    setExpandedCharacters(new Set());
    setIncludeVideos(false);
    setHasLocalVideos(false);
    loadBackupSelectionData()
      .then(([games, characters, combos, videos]) => {
        if (!active) return;
        setSelection(createExportSelection({ games, characters, combos }));
        setHasLocalVideos(videos > 0);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        reportError('ExportDialog.loadData', err);
        setSelection(
          createExportSelection({ games: [], characters: [], combos: [] }),
        );
        setLoading(false);
        notify.error('Failed to load export data');
      });
    return () => {
      active = false;
    };
  }, [open]);

  const sortedGames = useMemo(
    () => [...data.games].sort(compareEntityNames),
    [data.games],
  );
  const selectedVideoCount = hasLocalVideos
    ? selectedRecords.combos.filter((combo) => !!getLocalVideoId(combo.demoUrl))
        .length
    : 0;
  const exportVideos = includeVideos && selectedVideoCount > 0;

  const toggleExpandGame = (gameId: string) => {
    setExpandedGames((current) => {
      const next = new Set(current);
      if (next.has(gameId)) next.delete(gameId);
      else next.add(gameId);
      return next;
    });
  };
  const toggleExpandCharacter = (characterId: string) => {
    setExpandedCharacters((current) => {
      const next = new Set(current);
      if (next.has(characterId)) next.delete(characterId);
      else next.add(characterId);
      return next;
    });
  };

  const handleExport = () => {
    if (loading || selection.selected.size === 0) return;
    onExport(exportVideos, {
      gameIds: selectedRecords.games.map((game) => game.id),
      characterIds: selectedRecords.characters.map((character) => character.id),
      comboIds: selectedRecords.combos.map((combo) => combo.id),
    });
  };
  const nothingSelected = selection.selected.size === 0;

  const summary = [
    formatCount(selectedRecords.games.length, 'game'),
    formatCount(selectedRecords.characters.length, 'character'),
    formatCount(selectedRecords.combos.length, 'combo'),
  ].join(' · ');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="export-dialog flex max-h-[min(36rem,calc(100dvh-1rem))] max-w-[518px] flex-col overflow-hidden sm:max-h-[min(36rem,calc(100dvh-2rem))]"
        hideCloseButton
        initialFocus="title"
      >
        <DialogHeader>
          <DialogTitle accented>Export Data</DialogTitle>
          <DialogDescription>
            Choose which games, characters, or individual combos to include in
            the backup.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="px-3 py-3 sm:px-5">
          <section aria-label="Library selection">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2">
              <h3 className="text-sm font-semibold">Library selection</h3>
              <div className="flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSelection((current) => ({
                      ...current,
                      selected: new Set(current.leaves),
                    }))
                  }
                  disabled={loading}
                  className="h-8 px-2 text-xs"
                >
                  Select all
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setSelection((current) => ({
                      ...current,
                      selected: new Set(),
                    }))
                  }
                  disabled={loading}
                  className="h-8 px-2 text-xs"
                >
                  Clear
                </Button>
              </div>
            </div>

            <div className="divide-y divide-border/70 rounded-md border border-border bg-card/65 p-1">
              {loading ? (
                <p className="p-2 text-sm text-muted-foreground">Loading...</p>
              ) : data.games.length === 0 ? (
                <p className="p-2 text-sm text-muted-foreground">
                  No data to export.
                </p>
              ) : (
                sortedGames.map((game) => {
                  const characters = charactersByGame.get(game.id) ?? [];
                  const gameExpanded = expandedGames.has(game.id);

                  return (
                    <div key={game.id}>
                      <ExportSelectionRow
                        kind="game"
                        name={game.name}
                        checked={getExportCheckState(
                          selection,
                          'game',
                          game.id,
                        )}
                        onCheck={() =>
                          setSelection((current) =>
                            toggleExportNode(current, 'game', game.id),
                          )
                        }
                        details={formatCount(characters.length, 'character')}
                        branch={
                          characters.length
                            ? {
                                expanded: gameExpanded,
                                toggle: () => toggleExpandGame(game.id),
                              }
                            : undefined
                        }
                      />
                      {gameExpanded && (
                        <div className="ms-3 border-s border-border/70 ps-1 sm:ms-5">
                          {characters.map((character) => {
                            const combos =
                              combosByCharacter.get(character.id) ?? [];
                            const characterExpanded = expandedCharacters.has(
                              character.id,
                            );

                            return (
                              <div key={character.id}>
                                <ExportSelectionRow
                                  kind="character"
                                  name={character.name}
                                  checked={getExportCheckState(
                                    selection,
                                    'character',
                                    character.id,
                                  )}
                                  onCheck={() =>
                                    setSelection((current) =>
                                      toggleExportNode(
                                        current,
                                        'character',
                                        character.id,
                                      ),
                                    )
                                  }
                                  details={formatCount(combos.length, 'combo')}
                                  branch={
                                    combos.length
                                      ? {
                                          expanded: characterExpanded,
                                          toggle: () =>
                                            toggleExpandCharacter(character.id),
                                        }
                                      : undefined
                                  }
                                />
                                {characterExpanded && (
                                  <div className="ms-3 border-s border-border/70 ps-1 sm:ms-5">
                                    {combos.map((combo) => (
                                      <ExportSelectionRow
                                        key={combo.id}
                                        kind="combo"
                                        name={combo.name}
                                        checked={getExportCheckState(
                                          selection,
                                          'combo',
                                          combo.id,
                                        )}
                                        onCheck={() =>
                                          setSelection((current) =>
                                            toggleExportNode(
                                              current,
                                              'combo',
                                              combo.id,
                                            ),
                                          )
                                        }
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </DialogBody>

        <div className="flex shrink-0 items-center justify-between gap-3 px-3 py-2.5 sm:px-5">
          <div>
            <Label htmlFor={includeVideosId} className="text-sm">
              Include demo videos
            </Label>
            <p
              id={`${includeVideosId}-description`}
              className="mt-1 text-xs text-muted-foreground"
            >
              {loading
                ? 'Checking for local videos…'
                : selectedVideoCount > 0
                  ? `${formatCount(selectedVideoCount, 'local video')} available · ZIP when included`
                  : 'No local videos in this selection'}
            </p>
          </div>
          <Switch
            id={includeVideosId}
            aria-describedby={`${includeVideosId}-description`}
            checked={exportVideos}
            disabled={loading || selectedVideoCount === 0}
            onCheckedChange={setIncludeVideos}
          />
        </div>

        <DialogFooter>
          <output
            aria-label="Export summary"
            className="min-w-0 px-3 text-center text-xs text-muted-foreground"
          >
            {!loading && (
              <>
                {summary}
                {exportVideos && (
                  <>
                    {' · '}
                    <strong className="font-semibold text-foreground">
                      ZIP
                    </strong>
                  </>
                )}
              </>
            )}
          </output>
          <div className="flex items-center gap-2">
            <Button
              data-dialog-dismiss
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleExport}
              disabled={loading || nothingSelected}
            >
              Export
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
