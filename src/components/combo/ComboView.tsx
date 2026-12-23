import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  BookOpenIcon,
  CheckSquareIcon,
  CopyIcon,
  LinkIcon,
  NotePencilIcon,
  PaletteIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ComboFilters } from '@/components/combo/ComboFilters';
import { ComboFormDialog } from '@/components/combo/ComboFormDialog';
import { ComboSelectionToolbar } from '@/components/combo/ComboSelectionToolbar';
import { ComboViewEmptyState } from '@/components/combo/ComboViewEmptyState';
import {
  COMBO_DISPLAY_OPTIONS,
  ComboViewToolbar,
} from '@/components/combo/ComboViewToolbar';
import { SortableComboCard } from '@/components/combo/SortableComboCard';
import { VideoPlayerDialog } from '@/components/combo/VideoPlayerDialog';
import { ButtonColorDialog } from '@/components/shared/ButtonColorDialog';
import { DestructiveConfirmationDialog } from '@/components/shared/DestructiveConfirmationDialog';
import {
  EntityNotebook,
  type EntityNotebookRef,
  NotebookTriggerSlot,
  NotebookWorkspace,
} from '@/components/shared/EntityNotebook';
import {
  type LibraryCommand,
  LibraryCommandPalette,
} from '@/components/shared/LibraryCommandPalette';
import { LibraryPageHeader } from '@/components/shared/LibraryPageHeader';
import { WorkspaceArtwork } from '@/components/shared/WorkspaceArtwork';
import { useSettings, useSettingsActions } from '@/context/SettingsContext';
import { useComboDelete } from '@/hooks/useComboDelete';
import { useComboFilters } from '@/hooks/useComboFilters';
import { useComboOperations } from '@/hooks/useComboOperations';
import { useLibraryMotion } from '@/hooks/useLibraryMotion';
import { useNotebookOpen } from '@/hooks/useNotebookOpen';
import { useSelection } from '@/hooks/useSelection';
import { useVideoPlayer } from '@/hooks/useVideoPlayer';
import { reorderCombos } from '@/lib/application/comboCommands';
import { compareEntityNames } from '@/lib/entitySorting';
import type { Character, Combo, DisplayMode, Game } from '@/lib/types';

interface ComboViewProps {
  game: Game;
  character: Character;
  combos: Combo[];
}

export function ComboView({ game, character, combos }: ComboViewProps) {
  const settings = useSettings();
  const { setSetting } = useSettingsActions();
  const displayMode = settings.displayMode;
  const [colorDialogOpen, setColorDialogOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const filters = useComboFilters(combos);
  const exitLayer = useLibraryMotion(combos, filters.filteredCombos, {
    filterKey: JSON.stringify([
      filters.filterSearch,
      filters.filterTags,
      filters.filterDifficulty,
      filters.filterOutdated,
    ]),
    scope: character.id,
    entryAttribute: 'data-combo-entry',
  });
  const selection = useSelection();
  const videoPlayer = useVideoPlayer(settings.videoPlayerSize, character.id);
  const deleteState = useComboDelete({
    confirmBeforeDelete: settings.confirmBeforeDelete ?? false,
  });
  const operations = useComboOperations();

  const [showInfo, handleToggleInfo] = useNotebookOpen(character.id);
  const notebookRef = useRef<EntityNotebookRef>(null);

  const handleEditNote = useCallback(() => notebookRef.current?.editNote(), []);
  const handleDisplayModeChange = useCallback(
    async (mode: DisplayMode) => {
      await setSetting('displayMode', mode);
    },
    [setSetting],
  );
  const links = character.links ?? [];
  const sortedCombos = [...combos].sort(compareEntityNames);
  const combosWithDemos = sortedCombos.filter((combo) => combo.demoUrl);
  const pickCombo = (candidates: Combo[], run: (combo: Combo) => void) => ({
    searchLabel: 'Search combos',
    choices: candidates.map((combo) => ({
      id: combo.id,
      label: combo.name,
      run: () => run(combo),
    })),
  });
  const commands: LibraryCommand[] = [
    ...COMBO_DISPLAY_OPTIONS.map(({ mode, label, icon }) => ({
      id: mode,
      label,
      icon,
      current: displayMode === mode,
      run: () => {
        void handleDisplayModeChange(mode);
      },
    })),
    {
      id: 'add-combo',
      label: 'Add combo',
      icon: PlusIcon,
      keywords: 'create new',
      run: () => operations.setDialogOpen(true),
    },
    {
      id: 'open-notebook',
      label: 'Open Notes & Resources',
      icon: BookOpenIcon,
      keywords: 'notebook browse',
      run: () => notebookRef.current?.open(),
    },
    {
      id: 'character-note',
      label: 'Add or edit character notes',
      icon: NotePencilIcon,
      run: handleEditNote,
    },
    {
      id: 'add-resource',
      label: 'Add resource',
      icon: LinkIcon,
      keywords: 'link reference',
      run: () => notebookRef.current?.editResource(),
    },
    ...(links.length
      ? [
          {
            id: 'edit-resource',
            label: 'Edit resource',
            icon: LinkIcon,
            keywords: 'link reference',
            pick: {
              searchLabel: 'Search resources',
              choices: links.map((link) => ({
                id: link.id,
                label: link.label,
                detail: link.url,
                run: () => notebookRef.current?.editResource(link),
              })),
            },
          },
        ]
      : []),
    {
      id: 'game-buttons',
      label: 'Edit game buttons',
      icon: PaletteIcon,
      keywords: 'layout colors notation',
      run: () => setColorDialogOpen(true),
    },
    ...(combos.length
      ? [
          {
            id: 'edit-combo',
            label: 'Edit combo',
            icon: PencilIcon,
            pick: pickCombo(sortedCombos, operations.handleEdit),
          },
          {
            id: 'duplicate-combo',
            label: 'Duplicate combo',
            icon: CopyIcon,
            keywords: 'copy',
            pick: pickCombo(sortedCombos, operations.handleDuplicate),
          },
          {
            id: 'select-combos',
            label: 'Select combos',
            icon: CheckSquareIcon,
            keywords: 'bulk multiple',
            run: selection.toggleSelectionMode,
          },
        ]
      : []),
    ...(combosWithDemos.length
      ? [
          {
            id: 'watch-demo',
            label: 'Watch demo',
            icon: PlayIcon,
            keywords: 'play video',
            pick: pickCombo(combosWithDemos, videoPlayer.handleWatchDemo),
          },
        ]
      : []),
  ];

  // Sync video size from settings
  useEffect(() => {
    videoPlayer.setVideoSize(settings.videoPlayerSize);
  }, [settings.videoPlayerSize, videoPlayer]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleDragEnd = useCallback(
    async (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const oldIndex = filters.filteredCombos.findIndex(
        (c) => c.id === active.id,
      );
      const newIndex = filters.filteredCombos.findIndex(
        (c) => c.id === over.id,
      );
      if (oldIndex === -1 || newIndex === -1) return;

      const reordered = arrayMove(filters.filteredCombos, oldIndex, newIndex);
      await reorderCombos(reordered.map((combo) => combo.id));
    },
    [filters.filteredCombos],
  );

  const handleDelete = useCallback(
    async (comboId: string) => {
      await deleteState.handleDelete(comboId);
    },
    [deleteState],
  );

  const handleTagClick = useCallback(
    (tag: string) => {
      if (!filters.showFilters) filters.setShowFilters(true);
      filters.addFilterTag(tag);
    },
    [filters],
  );

  const handleBulkDelete = useCallback(async () => {
    const deleted = await deleteState.handleBulkDelete(selection.selectedIds);
    if (deleted) {
      selection.clearSelection();
    }
  }, [deleteState, selection.selectedIds, selection.clearSelection]);

  const handleBulkMarkOutdated = useCallback(async () => {
    await operations.handleBulkMarkOutdated(selection.selectedIds, true);
    selection.clearSelection();
  }, [operations, selection]);

  return (
    <NotebookWorkspace>
      <WorkspaceArtwork
        name={character.name}
        src={character.portraitImage}
        fit={character.portraitFit}
        zoom={character.portraitZoom}
        focalX={character.portraitPanX}
        focalY={character.portraitPanY}
      />
      <LibraryPageHeader
        title="Combos"
        controlsLabel="Combo controls"
        controls={
          combos.length > 0 ? (
            selection.isSelecting ? (
              <ComboSelectionToolbar
                leadingAction={<NotebookTriggerSlot />}
                selectedCount={selection.selectedIds.size}
                onSelectAll={() =>
                  selection.selectAll(
                    filters.filteredCombos.map((combo) => combo.id),
                  )
                }
                onDeselectAll={selection.deselectAll}
                onMarkOutdated={handleBulkMarkOutdated}
                onDelete={handleBulkDelete}
                onCancel={selection.clearSelection}
              />
            ) : (
              <ComboViewToolbar
                leadingAction={<NotebookTriggerSlot />}
                comboCount={combos.length}
                search={filters.filterSearch}
                onSearchChange={filters.setFilterSearch}
                displayMode={displayMode}
                onDisplayModeChange={handleDisplayModeChange}
                showFilters={filters.showFilters}
                onToggleFilters={() =>
                  filters.setShowFilters(!filters.showFilters)
                }
                activeFilterCount={filters.activeFilterCount}
                onToggleSelect={selection.toggleSelectionMode}
                onAddCombo={() => operations.setDialogOpen(true)}
                onOpenColorDialog={() => setColorDialogOpen(true)}
                onOpenPalette={() => setPaletteOpen(true)}
              />
            )
          ) : undefined
        }
      />
      <EntityNotebook
        key={character.id}
        ref={notebookRef}
        kind="character"
        entityId={character.id}
        entityName={character.name}
        notes={character.notes || ''}
        links={links}
        isOpen={showInfo}
        onToggle={handleToggleInfo}
        hideTrigger={combos.length === 0}
      />
      {!selection.isSelecting && (
        <LibraryCommandPalette
          title="Combo commands"
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          commands={commands}
        />
      )}

      <div className="relative" data-library-entries>
        {combos.length === 0 && (
          <ComboViewEmptyState
            game={game}
            character={character}
            onAddCombo={() => operations.setDialogOpen(true)}
            onEditNote={handleEditNote}
          />
        )}
        {combos.length > 0 && (
          <>
            {filters.hasActiveFilters && !filters.showFilters && (
              <p className="sr-only" aria-live="polite">
                {filters.filteredCombos.length} of {combos.length} combos
              </p>
            )}
            {/* Filter panel */}
            {filters.showFilters && (
              <ComboFilters
                filterTags={filters.filterTags}
                onToggleFilterTag={filters.toggleFilterTag}
                filterDifficulty={filters.filterDifficulty}
                onFilterDifficultyChange={filters.setFilterDifficulty}
                filterOutdated={filters.filterOutdated}
                onFilterOutdatedChange={filters.setFilterOutdated}
                allTags={filters.allTags}
                hasActiveFilters={filters.hasActiveFilters}
                onClearFilters={filters.clearFilters}
                filteredCount={filters.filteredCombos.length}
                totalCount={combos.length}
              />
            )}

            {/* Combo list with DnD */}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={filters.filteredCombos.map((c) => c.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="grid grid-cols-1 gap-4">
                  {filters.filteredCombos.map((combo) => (
                    <SortableComboCard
                      key={combo.id}
                      combo={combo}
                      game={game}
                      displayMode={displayMode}
                      onEdit={operations.handleEdit}
                      onDuplicate={operations.handleDuplicate}
                      onDelete={handleDelete}
                      onTagClick={handleTagClick}
                      onWatchDemo={videoPlayer.handleWatchDemo}
                      isDragDisabled={
                        filters.hasActiveFilters || selection.isSelecting
                      }
                      isSelecting={selection.isSelecting}
                      isSelected={selection.selectedIds.has(combo.id)}
                      onToggleSelect={selection.toggleSelect}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            {/* Empty filter results message */}
            {filters.filteredCombos.length === 0 && combos.length > 0 && (
              <div className="text-center py-12 text-muted-foreground">
                No combos match the current filters.
              </div>
            )}
          </>
        )}
        <div
          ref={exitLayer}
          className="pointer-events-none absolute inset-0 z-10"
          aria-hidden="true"
          inert
        />
      </div>

      {/* Dialogs */}
      <ComboFormDialog
        open={operations.dialogOpen}
        onOpenChange={(open) => {
          operations.setDialogOpen(open);
          if (!open) operations.setEditingCombo(null);
        }}
        game={game}
        character={character}
        editingCombo={operations.editingCombo}
        allTags={filters.allTags}
      />

      <ButtonColorDialog
        open={colorDialogOpen}
        onOpenChange={setColorDialogOpen}
        game={game}
      />

      <VideoPlayerDialog
        open={videoPlayer.videoPlayerOpen}
        onClose={videoPlayer.closeVideoPlayer}
        videoUrl={videoPlayer.videoPlayerUrl}
        title={videoPlayer.videoPlayerTitle}
        videoSize={videoPlayer.videoSize}
        onVideoSizeChange={videoPlayer.setVideoSize}
      />

      <DestructiveConfirmationDialog
        open={!!deleteState.deleteTarget}
        onOpenChange={(open) => !open && deleteState.setDeleteTarget(null)}
        title="Delete combo?"
        description={`This will permanently delete "${
          combos.find((combo) => combo.id === deleteState.deleteTarget)?.name
        }". This action cannot be undone.`}
        onConfirm={async () => {
          if (!deleteState.deleteTarget) return;
          const deleted = await deleteState.executeDelete(
            deleteState.deleteTarget,
          );
          if (deleted) deleteState.setDeleteTarget(null);
        }}
      />

      <DestructiveConfirmationDialog
        open={deleteState.bulkDeleteConfirm}
        onOpenChange={deleteState.setBulkDeleteConfirm}
        title={`Delete ${selection.selectedIds.size} combo${
          selection.selectedIds.size > 1 ? 's' : ''
        }?`}
        description="This will permanently delete the selected combos. This action cannot be undone."
        actionLabel={`Delete (${selection.selectedIds.size})`}
        onConfirm={async () => {
          const deleted = await deleteState.executeBulkDelete(
            selection.selectedIds,
          );
          if (deleted) {
            deleteState.setBulkDeleteConfirm(false);
            selection.clearSelection();
          }
        }}
      />
    </NotebookWorkspace>
  );
}
