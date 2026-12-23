import {
  CaretDownIcon,
  CheckSquareIcon,
  PaletteIcon,
  PlusIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { LibraryOverflowMenu } from '@/components/shared/LibraryOverflowMenu';
import { LibraryToolbarSearch } from '@/components/shared/LibraryToolbarSearch';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { CharacterSort } from '@/hooks/useCharacterFilters';
import type { CardGridLayout } from '@/lib/cardGrid';

const SORT_LABELS: Record<CharacterSort, string> = {
  'name-asc': 'Name A–Z',
  'name-desc': 'Name Z–A',
  combos: 'Most Combos',
  modified: 'Last Modified',
};

interface CharacterViewToolbarProps {
  leadingAction?: ReactNode;
  filterSearch: string;
  onFilterSearchChange: (value: string) => void;
  sortBy: CharacterSort;
  onSortByChange: (sort: CharacterSort) => void;
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  cardLayout: CardGridLayout;
  onCardSizeChange: (size: number) => void;
  onToggleSelect: () => void;
  onOpenColorDialog: () => void;
  onAddCharacter: () => void;
  onOpenPalette: () => void;
}

export function CharacterViewToolbar({
  leadingAction,
  filterSearch,
  onFilterSearchChange,
  sortBy,
  onSortByChange,
  viewMode,
  onViewModeChange,
  cardLayout,
  onCardSizeChange,
  onToggleSelect,
  onOpenColorDialog,
  onAddCharacter,
  onOpenPalette,
}: CharacterViewToolbarProps) {
  const isSortActive = sortBy !== 'name-asc';

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <LibraryToolbarSearch
        className="flex-[1_1_12.5rem] max-sm:basis-full"
        label="Search characters"
        placeholder="Search characters..."
        value={filterSearch}
        onChange={onFilterSearchChange}
        onOpenPalette={onOpenPalette}
      />

      <div className="flex flex-wrap items-center gap-2 min-w-0">
        {leadingAction}
        {/* Sort */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className={`relative flex items-center gap-1 bg-muted h-9 px-3 ${isSortActive ? 'text-accent-text' : ''}`}
            >
              <span className="text-xs">Sort</span>
              <CaretDownIcon className="w-3.5 h-3.5 opacity-60" />
              {isSortActive && (
                <span className="absolute -top-1 -right-1 w-2 h-2 bg-accent-text rounded-full" />
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {(Object.entries(SORT_LABELS) as [CharacterSort, string][]).map(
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
          label="More options"
          viewMode={viewMode}
          onViewModeChange={onViewModeChange}
          cardLayout={cardLayout}
          onCardSizeChange={onCardSizeChange}
          onOpenPalette={onOpenPalette}
        >
          <DropdownMenuItem onSelect={onToggleSelect}>
            <CheckSquareIcon className="size-4" />
            Select Characters
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onOpenColorDialog}>
            <PaletteIcon className="size-4" />
            Edit Game Buttons
          </DropdownMenuItem>
        </LibraryOverflowMenu>

        {/* Primary action */}
        <Button onClick={onAddCharacter} className="gap-2">
          <PlusIcon weight="bold" />
          Add Character
        </Button>
      </div>
    </div>
  );
}
