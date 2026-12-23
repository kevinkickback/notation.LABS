import {
  CheckIcon,
  CheckSquareIcon,
  FunnelIcon,
  ImagesIcon,
  PaletteIcon,
  PlusIcon,
  TextAlignLeftIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { LibraryToolbarSearch } from '@/components/shared/LibraryToolbarSearch';
import { WorkspaceOverflowMenu } from '@/components/shared/WorkspaceOverflowMenu';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import type { DisplayMode } from '@/lib/types';

export const COMBO_DISPLAY_OPTIONS = [
  { mode: 'colored-text', label: 'Text notation', icon: TextAlignLeftIcon },
  { mode: 'visual-icons', label: 'Icon notation', icon: ImagesIcon },
] as const satisfies readonly {
  mode: DisplayMode;
  label: string;
  icon: typeof ImagesIcon;
}[];

interface ComboViewToolbarProps {
  leadingAction?: ReactNode;
  comboCount: number;
  search: string;
  onSearchChange: (search: string) => void;
  displayMode: DisplayMode;
  onDisplayModeChange: (mode: DisplayMode) => Promise<void>;
  showFilters: boolean;
  onToggleFilters: () => void;
  activeFilterCount: number;
  onToggleSelect: () => void;
  onAddCombo: () => void;
  onOpenColorDialog: () => void;
  onOpenPalette: () => void;
}

export function ComboViewToolbar({
  leadingAction,
  comboCount,
  search,
  onSearchChange,
  displayMode,
  onDisplayModeChange,
  showFilters,
  onToggleFilters,
  activeFilterCount,
  onToggleSelect,
  onAddCombo,
  onOpenColorDialog,
  onOpenPalette,
}: ComboViewToolbarProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <LibraryToolbarSearch
        className="flex-[1_1_12.5rem] max-sm:basis-full"
        label="Search combos"
        placeholder={`Search ${comboCount} ${comboCount === 1 ? 'combo' : 'combos'}...`}
        value={search}
        onChange={onSearchChange}
        onOpenPalette={onOpenPalette}
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {leadingAction}
        <Button
          variant={showFilters ? 'secondary' : 'ghost'}
          onClick={onToggleFilters}
          title="Filter Combos"
          aria-expanded={showFilters}
          className="relative flex h-9 items-center gap-1.5 bg-muted px-3"
        >
          <FunnelIcon className="w-5 h-5" />
          <span className="text-xs leading-tight">Filter</span>
          {activeFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[1.1rem] h-[1.1rem] bg-primary text-primary-foreground rounded-sm text-[10px] font-bold flex items-center justify-center leading-none px-0.5">
              {activeFilterCount}
            </span>
          )}
        </Button>
        <WorkspaceOverflowMenu
          label="More options"
          onOpenPalette={onOpenPalette}
        >
          {COMBO_DISPLAY_OPTIONS.map(({ mode, label, icon: Icon }) => (
            <DropdownMenuItem
              key={mode}
              aria-current={displayMode === mode || undefined}
              onSelect={() => {
                void onDisplayModeChange(mode);
              }}
            >
              <Icon className="size-4" />
              {label}
              {displayMode === mode && <CheckIcon className="ml-auto size-4" />}
            </DropdownMenuItem>
          ))}
          <hr className="my-1 border-t" />
          <DropdownMenuItem onSelect={onToggleSelect}>
            <CheckSquareIcon className="w-4 h-4" />
            Select Combos
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onOpenColorDialog}>
            <PaletteIcon className="w-4 h-4" />
            Edit Game Buttons
          </DropdownMenuItem>
        </WorkspaceOverflowMenu>
        <Button onClick={onAddCombo} className="gap-2">
          <PlusIcon weight="bold" />
          Add Combo
        </Button>
      </div>
    </div>
  );
}
