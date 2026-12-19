import {
  CaretDownIcon,
  CheckSquareIcon,
  ListIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { CardSizeSlider } from '@/components/shared/CardSizeSlider';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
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
}

export function GameLibraryToolbar({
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
}: GameLibraryToolbarProps) {
  const isSortActive = sortBy !== 'name-asc';

  return (
    <div className="grid w-full grid-cols-[repeat(3,minmax(0,1fr))_auto] items-center gap-1.5 sm:grid-cols-[minmax(0,1fr)_repeat(4,auto)] sm:gap-2">
      {/* Search */}
      <div className="relative col-span-full flex min-w-0 items-center sm:col-span-1">
        <MagnifyingGlassIcon className="absolute left-2.5 w-4 h-4 text-muted-foreground pointer-events-none" />
        <Input
          placeholder="Search games..."
          type="search"
          aria-label="Search games"
          value={filterSearch}
          onChange={(e) => onFilterSearchChange(e.target.value)}
          className="h-9 w-full pl-8"
        />
      </div>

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
        <DropdownMenuContent align="start" side="top">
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

      {/* View */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className="flex min-w-0 items-center gap-1 bg-muted h-9 px-2 sm:px-3"
          >
            <span className="text-xs">View</span>
            <CaretDownIcon className="w-3.5 h-3.5 opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-52 p-3" align="start" side="top">
          <div className="space-y-3">
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-1.5">
                Layout
              </p>
              <div className="flex items-center bg-muted rounded-md">
                <Button
                  variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                  className="flex-1 h-8 px-2 rounded-r-none flex items-center gap-1.5 text-xs"
                  onClick={() => onViewModeChange('grid')}
                >
                  <SquaresFourIcon className="w-4 h-4" />
                  Grid
                </Button>
                <Button
                  variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                  className="flex-1 h-8 px-2 rounded-l-none flex items-center gap-1.5 text-xs"
                  onClick={() => onViewModeChange('list')}
                >
                  <ListIcon className="w-4 h-4" />
                  List
                </Button>
              </div>
            </div>
            {viewMode === 'grid' && (
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1.5">
                  Card Size
                </p>
                <CardSizeSlider
                  layout={cardLayout}
                  onSizeChange={onCardSizeChange}
                />
              </div>
            )}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button
        variant="ghost"
        className="h-9 min-w-0 gap-1 bg-muted px-2 text-xs sm:px-3"
        aria-label="Select Games"
        onClick={onToggleSelect}
      >
        <CheckSquareIcon className="hidden size-4 sm:block" />
        Select
      </Button>

      {/* Primary action */}
      <Button onClick={onAddGame} className="gap-1 px-2.5 sm:gap-2 sm:px-3">
        <PlusIcon weight="bold" />
        Add Game
      </Button>
    </div>
  );
}
