import {
  FolderOpenIcon,
  NotePencilIcon,
  PaletteIcon,
  PencilIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { ButtonColorDialog } from '@/components/shared/ButtonColorDialog';
import { DestructiveConfirmationDialog } from '@/components/shared/DestructiveConfirmationDialog';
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
import { useGameDelete } from '@/hooks/useGameDelete';
import { useGameFilters } from '@/hooks/useGameFilters';
import { useGameOperations } from '@/hooks/useGameOperations';
import { useGameStatistics } from '@/hooks/useGameStatistics';
import { useGameStats } from '@/hooks/useGameStats';
import { useGameViewMode } from '@/hooks/useGameViewMode';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useLibraryMotion } from '@/hooks/useLibraryMotion';
import { useSelection } from '@/hooks/useSelection';
import { setGameFavorite } from '@/lib/application/gameCommands';
import { compareEntityNames, compareFavoritesFirst } from '@/lib/entitySorting';
import { reportError } from '@/lib/errors';
import { notify } from '@/lib/notifications';
import { useAppStore } from '@/lib/store';
import type { Game } from '@/lib/types';
import { GameFormDialog } from './GameFormDialog';
import { GameGridCard } from './GameGridCard';
import { GameLibraryEmptyState } from './GameLibraryEmptyState';
import { GameLibraryToolbar } from './GameLibraryToolbar';
import { GameListCard } from './GameListCard';

interface GameLibraryProps {
  games: Game[];
}

function searchGames(games: Game[], search: string) {
  const query = search.toLowerCase();
  return games.filter((game) => game.name.toLowerCase().includes(query));
}

export function GameLibrary({ games }: GameLibraryProps) {
  const isMobile = useIsMobile();
  const { setSelectedGame } = useAppStore();
  const settings = useSettings();
  const { isSelecting, setIsSelecting, selectedIds, setSelectedIds } =
    useSelection();
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusGameNotes, setFocusGameNotes] = useState(false);
  const [buttonGameId, setButtonGameId] = useState<string>();
  const [colorDialogOpen, setColorDialogOpen] = useState(false);

  const filters = useGameFilters();
  const viewMode = useGameViewMode(settings.gameCardSize);
  const grid = useCardGrid(viewMode.cardSize, viewMode.viewMode === 'grid');
  const deleteState = useGameDelete();
  const operations = useGameOperations();
  const buttonGame = games.find((game) => game.id === buttonGameId);
  const pickGame = (run: (game: Game) => void) => ({
    searchLabel: 'Search games',
    choices: [...games].sort(compareEntityNames).map((game) => ({
      id: game.id,
      label: game.name,
      run: () => run(game),
    })),
  });
  const commands: LibraryCommand[] = [
    ...(games.length
      ? libraryViewCommands(viewMode.viewMode, viewMode.setViewMode)
      : []),
    {
      id: 'add-game',
      label: 'Add game',
      icon: PlusIcon,
      keywords: 'create new',
      run: operations.openAddDialog,
    },
    ...(games.length
      ? [
          {
            id: 'open-game',
            label: 'Open game',
            icon: FolderOpenIcon,
            pick: pickGame((game) => setSelectedGame(game.id)),
          },
          {
            id: 'edit-game',
            label: 'Edit game',
            icon: PencilIcon,
            pick: pickGame(operations.openEditDialog),
          },
          {
            id: 'game-note',
            label: 'Add or edit game notes',
            icon: NotePencilIcon,
            pick: pickGame((game) => {
              setFocusGameNotes(true);
              operations.openEditDialog(game);
            }),
          },
          {
            id: 'game-buttons',
            label: 'Edit game buttons',
            icon: PaletteIcon,
            keywords: 'layout colors notation',
            pick: pickGame((game) => {
              setButtonGameId(game.id);
              setColorDialogOpen(true);
            }),
          },
        ]
      : []),
  ];

  // Read stats inputs in one reactive transaction to reduce query churn.
  const gameStatsData = useGameStatistics();
  const characters = gameStatsData?.characters;
  const combos = gameStatsData?.combos;

  const stats = useGameStats(games, characters, combos);

  const filteredAndSorted = useMemo(() => {
    const result = searchGames(games, filters.filterSearch);
    result.sort((a, b) => {
      const favoriteOrder = compareFavoritesFirst(a, b);
      if (favoriteOrder !== 0) return favoriteOrder;

      let sortOrder: number;
      switch (filters.sortBy) {
        case 'name-asc':
          sortOrder = compareEntityNames(a, b);
          break;
        case 'name-desc':
          sortOrder = compareEntityNames(b, a);
          break;
        case 'characters':
          sortOrder =
            (stats.charCountByGame[b.id] || 0) -
            (stats.charCountByGame[a.id] || 0);
          break;
        case 'combos':
          sortOrder =
            (stats.comboCountByGame[b.id] || 0) -
            (stats.comboCountByGame[a.id] || 0);
          break;
        case 'modified':
          sortOrder =
            (stats.lastModifiedByGame[b.id] || 0) -
            (stats.lastModifiedByGame[a.id] || 0);
          break;
        default:
          sortOrder = 0;
      }
      return sortOrder || compareEntityNames(a, b);
    });
    return result;
  }, [
    games,
    filters.sortBy,
    filters.filterSearch,
    stats.charCountByGame,
    stats.comboCountByGame,
    stats.lastModifiedByGame,
  ]);
  const { preview, previewEvents } = useArtworkPreview(filteredAndSorted);
  const exitLayer = useLibraryMotion(games, filteredAndSorted, {
    filterKey: filters.filterSearch,
    layout: viewMode.viewMode,
    cardSize: viewMode.cardSize,
  });

  const handleToggleFavorite = async (game: Game) => {
    try {
      await setGameFavorite(game.id, !game.favorite);
    } catch (error) {
      reportError('GameLibrary.toggleFavorite', error);
      notify.error('Failed to update favorite');
    }
  };

  // Handle delete with optional confirmation
  const handleDelete = async (game: Game) => {
    if (settings.confirmBeforeDelete) {
      deleteState.setDeleteTarget(game);
    } else {
      const deleted = await deleteState.handleDeleteGame(game);
      if (deleted) {
        setSelectedIds((prev) => {
          if (!prev.has(game.id)) return prev;
          const next = new Set(prev);
          next.delete(game.id);
          return next;
        });
      }
    }
  };

  // Handle confirmed delete
  const handleConfirmedDelete = async () => {
    if (deleteState.deleteTarget) {
      const deletedId = deleteState.deleteTarget.id;
      const deleted = await deleteState.handleDeleteGame(
        deleteState.deleteTarget,
      );
      if (deleted) {
        setSelectedIds((prev) => {
          if (!prev.has(deletedId)) return prev;
          const next = new Set(prev);
          next.delete(deletedId);
          return next;
        });
      }
    }
  };

  const handleGameSelect = (gameId: string) => {
    if (!isSelecting) {
      setSelectedGame(gameId);
      return;
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(gameId)) next.delete(gameId);
      else next.add(gameId);
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (settings.confirmBeforeDelete) {
      setBulkDeleteConfirm(true);
      return;
    }
    const selectedGames = games.filter((g) => selectedIds.has(g.id));
    const deleted = await deleteState.handleBulkDeleteGames(selectedGames);
    if (deleted) {
      setSelectedIds(new Set());
      setIsSelecting(false);
    }
  };

  const selectedCascadeCounts = useMemo(() => {
    let characterCount = 0;
    let comboCount = 0;
    for (const id of selectedIds) {
      characterCount += stats.charCountByGame[id] || 0;
      comboCount += stats.comboCountByGame[id] || 0;
    }
    return { characterCount, comboCount };
  }, [selectedIds, stats.charCountByGame, stats.comboCountByGame]);

  const controls = isSelecting ? (
    <SelectionToolbar
      selectedCount={selectedIds.size}
      onSelectAll={() =>
        setSelectedIds(new Set(filteredAndSorted.map((g) => g.id)))
      }
      onDeselectAll={() => setSelectedIds(new Set())}
      onDelete={() => {
        void handleBulkDelete();
      }}
      onCancel={() => {
        setIsSelecting(false);
        setSelectedIds(new Set());
      }}
    />
  ) : (
    <GameLibraryToolbar
      gameCount={games.length}
      filterSearch={filters.filterSearch}
      onFilterSearchChange={filters.setFilterSearch}
      sortBy={filters.sortBy}
      onSortByChange={filters.setSortBy}
      viewMode={viewMode.viewMode}
      onViewModeChange={viewMode.setViewMode}
      cardLayout={grid.layout}
      onCardSizeChange={viewMode.handleCardSizeChange}
      onToggleSelect={() => setIsSelecting(true)}
      onAddGame={() => operations.openAddDialog()}
      onOpenPalette={() => setPaletteOpen(true)}
    />
  );

  return (
    <div className="relative">
      {preview && (
        <WorkspaceArtwork
          name={preview.name}
          src={preview.logoImage}
          fit={preview.coverFit}
          zoom={preview.coverZoom}
          focalX={preview.coverPanX}
          focalY={preview.coverPanY}
        />
      )}
      {games.length === 0 ? (
        <GameLibraryEmptyState onAddGame={operations.openAddDialog} />
      ) : (
        <>
          <LibraryPageHeader
            title="Game Library"
            controlsLabel="Game library controls"
            controls={controls}
          />
          <p className="sr-only" aria-live="polite">
            {filters.filterSearch &&
              `${filteredAndSorted.length} of ${games.length} games`}
          </p>

          {/* Games Grid/List */}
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
                    gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${viewMode.cardSize}px), 1fr))`,
                  }
                : undefined
            }
          >
            {filteredAndSorted.map((game) =>
              viewMode.viewMode === 'grid' ? (
                <GameGridCard
                  key={game.id}
                  game={game}
                  charCount={stats.charCountByGame[game.id] || 0}
                  isMobile={isMobile}
                  isSelecting={isSelecting}
                  isSelected={selectedIds.has(game.id)}
                  onSelect={() => handleGameSelect(game.id)}
                  onEdit={() => operations.openEditDialog(game)}
                  onDelete={() => handleDelete(game)}
                  onToggleFavorite={() => void handleToggleFavorite(game)}
                />
              ) : (
                <GameListCard
                  key={game.id}
                  game={game}
                  charCount={stats.charCountByGame[game.id] || 0}
                  comboCount={stats.comboCountByGame[game.id] || 0}
                  lastModified={
                    stats.lastModifiedByGame[game.id] || game.updatedAt
                  }
                  isMobile={isMobile}
                  isSelecting={isSelecting}
                  isSelected={selectedIds.has(game.id)}
                  onSelect={() => handleGameSelect(game.id)}
                  onEdit={() => operations.openEditDialog(game)}
                  onDelete={() => handleDelete(game)}
                  onToggleFavorite={() => void handleToggleFavorite(game)}
                />
              ),
            )}
          </div>
        </>
      )}
      <div
        ref={exitLayer}
        className="pointer-events-none absolute inset-0 z-10"
        aria-hidden="true"
        inert
      />

      {/* Keep the editor mounted when the first saved record appears. */}
      <GameFormDialog
        open={operations.gameDialogOpen}
        onOpenChange={(open) => {
          operations.setGameDialogOpen(open);
          if (!open) setFocusGameNotes(false);
        }}
        editingGame={operations.editingGame}
        focusNotes={focusGameNotes}
      />
      {!isSelecting && (
        <LibraryCommandPalette
          title="Game Library commands"
          open={paletteOpen}
          onOpenChange={setPaletteOpen}
          commands={commands}
        />
      )}
      {buttonGame && (
        <ButtonColorDialog
          open={colorDialogOpen}
          onOpenChange={setColorDialogOpen}
          game={buttonGame}
        />
      )}

      {settings.confirmBeforeDelete && (
        <DestructiveConfirmationDialog
          open={!!deleteState.deleteTarget}
          onOpenChange={(open) => !open && deleteState.setDeleteTarget(null)}
          title={`Delete ${deleteState.deleteTarget?.name}?`}
          description={(() => {
            if (!deleteState.deleteTarget) return '';
            const characterCount =
              stats.charCountByGame[deleteState.deleteTarget.id] || 0;
            const comboCount =
              stats.comboCountByGame[deleteState.deleteTarget.id] || 0;
            if (characterCount === 0) {
              return 'This game has no characters or combos. This action cannot be undone.';
            }
            return `This will also delete ${characterCount} character${characterCount !== 1 ? 's' : ''} and ${comboCount} combo${comboCount !== 1 ? 's' : ''}. This action cannot be undone.`;
          })()}
          onConfirm={handleConfirmedDelete}
        />
      )}

      <DestructiveConfirmationDialog
        open={bulkDeleteConfirm}
        onOpenChange={setBulkDeleteConfirm}
        title={`Delete ${selectedIds.size} game${selectedIds.size !== 1 ? 's' : ''}?`}
        description={`This will also delete ${selectedCascadeCounts.characterCount} character${selectedCascadeCounts.characterCount !== 1 ? 's' : ''} and ${selectedCascadeCounts.comboCount} combo${selectedCascadeCounts.comboCount !== 1 ? 's' : ''}. This action cannot be undone.`}
        actionLabel={`Delete Selected (${selectedIds.size})`}
        onConfirm={async () => {
          const selectedGames = games.filter((game) =>
            selectedIds.has(game.id),
          );
          const deleted =
            await deleteState.handleBulkDeleteGames(selectedGames);
          if (deleted) {
            setBulkDeleteConfirm(false);
            setSelectedIds(new Set());
            setIsSelecting(false);
          }
        }}
      />
    </div>
  );
}
