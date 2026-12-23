import {
  FolderOpenIcon,
  NotePencilIcon,
  PaletteIcon,
  PencilIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useMemo, useRef, useState } from 'react';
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
  libraryViewCommands,
} from '@/components/shared/LibraryCommandPalette';
import { LibraryPageHeader } from '@/components/shared/LibraryPageHeader';
import { SelectionToolbar } from '@/components/shared/SelectionToolbar';
import {
  useArtworkPreview,
  WorkspaceArtwork,
} from '@/components/shared/WorkspaceArtwork';
import { useSettings } from '@/context/SettingsContext';
import { useCardGrid } from '@/hooks/useCardGrid';
import { useCharacterComboStatistics } from '@/hooks/useCharacterComboStatistics';
import { useCharacterDelete } from '@/hooks/useCharacterDelete';
import { useCharacterFilters } from '@/hooks/useCharacterFilters';
import { useCharacterOperations } from '@/hooks/useCharacterOperations';
import { useCharacterViewMode } from '@/hooks/useCharacterViewMode';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useLibraryMotion } from '@/hooks/useLibraryMotion';
import { useNotebookOpen } from '@/hooks/useNotebookOpen';
import { useSelection } from '@/hooks/useSelection';
import { setCharacterFavorite } from '@/lib/application/characterCommands';
import { compareEntityNames } from '@/lib/entitySorting';
import { reportError } from '@/lib/errors';
import { notify } from '@/lib/notifications';
import { useAppStore } from '@/lib/store';
import type { Character, Game } from '@/lib/types';
import { CharacterFormDialog } from './CharacterFormDialog';
import { CharacterGridCard } from './CharacterGridCard';
import { CharacterListCard } from './CharacterListCard';
import { CharacterViewEmptyState } from './CharacterViewEmptyState';
import { CharacterViewToolbar } from './CharacterViewToolbar';

interface CharacterViewProps {
  game: Game;
  characters: Character[];
}

export function CharacterView({ game, characters }: CharacterViewProps) {
  const isMobile = useIsMobile();
  const { setSelectedCharacter } = useAppStore();
  const settings = useSettings();

  const [colorDialogOpen, setColorDialogOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);

  const selection = useSelection();
  const viewMode = useCharacterViewMode(settings.characterCardSize);
  const grid = useCardGrid(
    viewMode.cardSize,
    viewMode.viewMode === 'grid',
    4 / 3,
  );
  const deleteState = useCharacterDelete();
  const operations = useCharacterOperations();

  const [showNotes, handleToggleNotes] = useNotebookOpen(game.id);
  const notebookRef = useRef<EntityNotebookRef>(null);
  const pickCharacter = (run: (character: Character) => void) => ({
    searchLabel: 'Search characters',
    choices: [...characters].sort(compareEntityNames).map((character) => ({
      id: character.id,
      label: character.name,
      run: () => run(character),
    })),
  });
  const commands: LibraryCommand[] = [
    ...(characters.length
      ? libraryViewCommands(viewMode.viewMode, viewMode.setViewMode)
      : []),
    {
      id: 'add-character',
      label: 'Add character',
      icon: PlusIcon,
      keywords: 'create new',
      run: operations.openAddDialog,
    },
    {
      id: 'game-note',
      label: 'Add or edit game notes',
      icon: NotePencilIcon,
      run: () => notebookRef.current?.editNote(),
    },
    {
      id: 'game-buttons',
      label: 'Edit game buttons',
      icon: PaletteIcon,
      keywords: 'layout colors notation',
      run: () => setColorDialogOpen(true),
    },
    ...(characters.length
      ? [
          {
            id: 'open-character',
            label: 'Open character',
            icon: FolderOpenIcon,
            pick: pickCharacter((character) =>
              setSelectedCharacter(character.id),
            ),
          },
          {
            id: 'edit-character',
            label: 'Edit character',
            icon: PencilIcon,
            pick: pickCharacter(operations.openEditDialog),
          },
        ]
      : []),
  ];

  const combos = useCharacterComboStatistics(
    characters.map((character) => character.id),
  );

  const comboCountByChar = useMemo(() => {
    const map: Record<string, number> = {};
    for (const combo of combos || []) {
      map[combo.characterId] = (map[combo.characterId] || 0) + 1;
    }
    return map;
  }, [combos]);

  const lastModifiedByChar = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of characters) {
      map[c.id] = c.updatedAt;
    }
    for (const combo of combos || []) {
      if (combo.updatedAt > (map[combo.characterId] || 0)) {
        map[combo.characterId] = combo.updatedAt;
      }
    }
    return map;
  }, [characters, combos]);

  const filters = useCharacterFilters(
    characters,
    comboCountByChar,
    lastModifiedByChar,
  );
  const { preview, previewEvents } = useArtworkPreview(
    filters.filteredAndSorted,
  );
  const exitLayer = useLibraryMotion(characters, filters.filteredAndSorted, {
    filterKey: filters.filterSearch,
    layout: viewMode.viewMode,
    cardSize: viewMode.cardSize,
    scope: game.id,
  });

  const handleToggleFavorite = async (character: Character) => {
    try {
      await setCharacterFavorite(character.id, !character.favorite);
    } catch (error) {
      reportError('CharacterView.toggleFavorite', error);
      notify.error('Failed to update favorite');
    }
  };

  const handleDeleteCharacter = async (character: Character) => {
    const deleted = await deleteState.handleDeleteCharacter(character);
    if (deleted) {
      selection.setSelectedIds((prev) => {
        if (!prev.has(character.id)) return prev;
        const next = new Set(prev);
        next.delete(character.id);
        return next;
      });
    }
    return deleted;
  };

  const handleCharacterSelect = (characterId: string) => {
    if (!selection.isSelecting) {
      setSelectedCharacter(characterId);
      return;
    }
    selection.toggleSelect(characterId);
  };

  const selectedComboCount = useMemo(() => {
    let comboCount = 0;
    for (const id of selection.selectedIds) {
      comboCount += comboCountByChar[id] || 0;
    }
    return comboCount;
  }, [selection.selectedIds, comboCountByChar]);

  const handleBulkDelete = async () => {
    if (selection.selectedIds.size === 0) return;
    if (settings.confirmBeforeDelete) {
      setBulkDeleteConfirm(true);
      return;
    }
    const selectedCharacters = characters.filter((character) =>
      selection.selectedIds.has(character.id),
    );
    const deleted =
      await deleteState.handleBulkDeleteCharacters(selectedCharacters);
    if (deleted) {
      selection.clearSelection();
    }
  };

  return (
    <NotebookWorkspace>
      <div className="relative">
        <WorkspaceArtwork
          name={preview?.name ?? game.name}
          src={preview ? preview.portraitImage : game.logoImage}
          fit={preview ? preview.portraitFit : game.coverFit}
          zoom={preview ? preview.portraitZoom : game.coverZoom}
          focalX={preview ? preview.portraitPanX : game.coverPanX}
          focalY={preview ? preview.portraitPanY : game.coverPanY}
        />
        {characters.length === 0 ? (
          <>
            <LibraryPageHeader
              title="Characters"
              controlsLabel="Character controls"
            />
            <CharacterViewEmptyState
              game={game}
              onAddCharacter={operations.openAddDialog}
            />
          </>
        ) : (
          <LibraryPageHeader
            title="Characters"
            controlsLabel="Character controls"
            controls={
              selection.isSelecting ? (
                <SelectionToolbar
                  leadingAction={<NotebookTriggerSlot />}
                  selectedCount={selection.selectedIds.size}
                  onSelectAll={() =>
                    selection.selectAll(
                      filters.filteredAndSorted.map((c) => c.id),
                    )
                  }
                  onDeselectAll={selection.deselectAll}
                  onDelete={() => {
                    void handleBulkDelete();
                  }}
                  onCancel={selection.clearSelection}
                />
              ) : (
                <CharacterViewToolbar
                  leadingAction={<NotebookTriggerSlot />}
                  filterSearch={filters.filterSearch}
                  onFilterSearchChange={filters.setFilterSearch}
                  sortBy={filters.sortBy}
                  onSortByChange={filters.setSortBy}
                  viewMode={viewMode.viewMode}
                  onViewModeChange={viewMode.setViewMode}
                  cardLayout={grid.layout}
                  onCardSizeChange={viewMode.handleCardSizeChange}
                  onToggleSelect={selection.toggleSelectionMode}
                  onOpenColorDialog={() => setColorDialogOpen(true)}
                  onAddCharacter={operations.openAddDialog}
                  onOpenPalette={() => setPaletteOpen(true)}
                />
              )
            }
          />
        )}

        <EntityNotebook
          key={game.id}
          ref={notebookRef}
          kind="game"
          entityId={game.id}
          entityName={game.name}
          notes={game.notes || ''}
          isOpen={showNotes}
          onToggle={handleToggleNotes}
        />
        {!selection.isSelecting && (
          <LibraryCommandPalette
            title="Character commands"
            open={paletteOpen}
            onOpenChange={setPaletteOpen}
            commands={commands}
          />
        )}

        {characters.length > 0 && (
          <div
            ref={grid.ref}
            data-library-entries
            {...previewEvents}
            className={
              viewMode.viewMode === 'list'
                ? 'flex flex-col gap-3'
                : 'grid items-start gap-4'
            }
            style={
              viewMode.viewMode === 'grid'
                ? {
                    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${Math.round((viewMode.cardSize * 4) / 3)}px), 1fr))`,
                  }
                : undefined
            }
          >
            {filters.filteredAndSorted.map((character) =>
              viewMode.viewMode === 'grid' ? (
                <CharacterGridCard
                  key={character.id}
                  character={character}
                  comboCount={comboCountByChar[character.id] || 0}
                  isMobile={isMobile}
                  isSelecting={selection.isSelecting}
                  isSelected={selection.selectedIds.has(character.id)}
                  orientation={
                    character.portraitOrientation ??
                    settings.characterCardOrientation ??
                    'landscape'
                  }
                  onSelect={() => handleCharacterSelect(character.id)}
                  onEdit={() => operations.openEditDialog(character)}
                  onDelete={() => {
                    if (settings.confirmBeforeDelete) {
                      deleteState.setDeleteTarget(character);
                    } else {
                      void handleDeleteCharacter(character);
                    }
                  }}
                  onToggleFavorite={() => void handleToggleFavorite(character)}
                />
              ) : (
                <CharacterListCard
                  key={character.id}
                  character={character}
                  comboCount={comboCountByChar[character.id] || 0}
                  lastModified={
                    lastModifiedByChar[character.id] || character.updatedAt
                  }
                  isMobile={isMobile}
                  isSelecting={selection.isSelecting}
                  isSelected={selection.selectedIds.has(character.id)}
                  onSelect={() => handleCharacterSelect(character.id)}
                  onEdit={() => operations.openEditDialog(character)}
                  onDelete={() => {
                    if (settings.confirmBeforeDelete) {
                      deleteState.setDeleteTarget(character);
                    } else {
                      void handleDeleteCharacter(character);
                    }
                  }}
                  onToggleFavorite={() => void handleToggleFavorite(character)}
                />
              ),
            )}
          </div>
        )}
        <div
          ref={exitLayer}
          className="pointer-events-none absolute inset-0 z-10"
          aria-hidden="true"
          inert
        />
      </div>

      <CharacterFormDialog
        open={operations.characterDialogOpen}
        onOpenChange={operations.setCharacterDialogOpen}
        editingCharacter={operations.editingCharacter}
        game={game}
      />

      {settings.confirmBeforeDelete && (
        <DestructiveConfirmationDialog
          open={!!deleteState.deleteTarget}
          onOpenChange={(open) => !open && deleteState.setDeleteTarget(null)}
          title={`Delete ${deleteState.deleteTarget?.name}?`}
          description={(() => {
            if (!deleteState.deleteTarget) return '';
            const comboCount =
              comboCountByChar[deleteState.deleteTarget.id] || 0;
            if (comboCount === 0) {
              return 'This character has no combos. This action cannot be undone.';
            }
            return `This will also delete ${comboCount} combo${comboCount !== 1 ? 's' : ''}. This action cannot be undone.`;
          })()}
          onConfirm={async () => {
            if (deleteState.deleteTarget) {
              await handleDeleteCharacter(deleteState.deleteTarget);
            }
          }}
        />
      )}

      <DestructiveConfirmationDialog
        open={bulkDeleteConfirm}
        onOpenChange={setBulkDeleteConfirm}
        title={`Delete ${selection.selectedIds.size} character${
          selection.selectedIds.size !== 1 ? 's' : ''
        }?`}
        description={`This will also delete ${selectedComboCount} combo${selectedComboCount !== 1 ? 's' : ''}. This action cannot be undone.`}
        actionLabel={`Delete Selected (${selection.selectedIds.size})`}
        onConfirm={async () => {
          const selectedCharacters = characters.filter((character) =>
            selection.selectedIds.has(character.id),
          );
          const deleted =
            await deleteState.handleBulkDeleteCharacters(selectedCharacters);
          if (deleted) {
            setBulkDeleteConfirm(false);
            selection.clearSelection();
          }
        }}
      />

      <ButtonColorDialog
        open={colorDialogOpen}
        onOpenChange={setColorDialogOpen}
        game={game}
      />
    </NotebookWorkspace>
  );
}
