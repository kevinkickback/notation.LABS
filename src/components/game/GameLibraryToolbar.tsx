import {
  CaretDownIcon,
  CheckSquareIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import { LibraryOverflowMenu } from '@/components/shared/LibraryOverflowMenu';
import { LibraryToolbarSearch } from '@/components/shared/LibraryToolbarSearch';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { CardGridLayout } from '@/lib/cardGrid';
import type { GameSort } from '@/lib/types';

const SORT_LABELS: Record<GameSort, string> = {
  'name-asc': 'Name A–Z',
  'name-desc': 'Name Z–A',
  characters: 'Most Characters',
  combos: 'Most Combos',
  modified: 'Last Modified',
};

interface GameLibraryToolbarProps {
  gameCount: number;
  filterSearch: string;
  onFilterSearchChange: (value: string) => void;
  sortBy: GameSort;
  onSortByChange: (sort: GameSort) => void;
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  cardLayout: CardGridLayout;
  onCardSizeChange: (size: number) => void;
  onToggleSelect: () => void;
  onAddGame: () => void;
  onOpenPalette: () => void;
}

export function GameLibraryToolbar({
  gameCount,
  filterSearch,
  onFilterSearchChange,
  sortBy,
  onSortByChange,
  viewMode,
  onViewModeChange,
  cardLayout,
  onCardSizeChange,
  onToggleSelect,
  onAddGame,
  onOpenPalette,
}: GameLibraryToolbarProps) {
  const isSortActive = sortBy !== 'name-asc';

  return (
    <div className="grid w-full grid-cols-[repeat(2,minmax(0,1fr))_auto] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_repeat(3,auto)] sm:gap-2">
      <LibraryToolbarSearch
        className="col-span-full sm:col-span-1"
        label="Search games"
        placeholder={`Search ${gameCount} ${gameCount === 1 ? 'game' : 'games'}...`}
        value={filterSearch}
        onChange={onFilterSearchChange}
        onOpenPalette={onOpenPalette}
      />

      {/* Sort */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className={`relative flex min-w-0 items-center gap-1 bg-muted h-9 px-2 sm:px-3 ${isSortActive ? 'text-accent-text' : ''}`}
          >
            <span className="text-xs">Sort</span>
            <CaretDownIcon className="w-3.5 h-3.5 opacity-60" />
            {isSortActive && (
              <span className="absolute -top-1 -right-1 w-2 h-2 bg-accent-text rounded-full" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {(Object.entries(SORT_LABELS) as [GameSort, string][]).map(
            ([value, label]) => (
              <DropdownMenuItem
                key={value}
                onClick={() => onSortByChange(value)}
                data-active={sortBy === value}
                className="data-[active=true]:bg-accent data-[active=true]:text-accent-foreground"
              >
                {label}
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <LibraryOverflowMenu
        label="More library actions"
        viewMode={viewMode}
        onViewModeChange={onViewModeChange}
        cardLayout={cardLayout}
        onCardSizeChange={onCardSizeChange}
        onOpenPalette={onOpenPalette}
      >
        <DropdownMenuItem onSelect={onToggleSelect}>
          <CheckSquareIcon className="size-4" />
          Select Games
        </DropdownMenuItem>
      </LibraryOverflowMenu>

      {/* Primary action */}
      <Button onClick={onAddGame} className="gap-1 px-2.5 sm:gap-2 sm:px-3">
        <PlusIcon weight="bold" />
        Add Game
      </Button>
    </div>
  );
}
