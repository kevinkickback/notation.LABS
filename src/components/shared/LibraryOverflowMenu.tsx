import { CheckIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import type { CardGridLayout } from '@/lib/cardGrid';
import { CardSizeSlider } from './CardSizeSlider';
import { LIBRARY_VIEWS, type LibraryViewMode } from './LibraryCommandPalette';
import { WorkspaceOverflowMenu } from './WorkspaceOverflowMenu';

export function LibraryOverflowMenu({
  label,
  viewMode,
  onViewModeChange,
  cardLayout,
  onCardSizeChange,
  onOpenPalette,
  children,
}: {
  label: string;
  viewMode: LibraryViewMode;
  onViewModeChange: (mode: LibraryViewMode) => void;
  cardLayout: CardGridLayout;
  onCardSizeChange: (size: number) => void;
  onOpenPalette: () => void;
  children: ReactNode;
}) {
  return (
    <WorkspaceOverflowMenu label={label} onOpenPalette={onOpenPalette}>
      {LIBRARY_VIEWS.map(({ mode, label: viewLabel, icon: Icon }) => (
        <DropdownMenuItem
          key={mode}
          aria-current={viewMode === mode || undefined}
          onSelect={() => onViewModeChange(mode)}
        >
          <Icon className="size-4" />
          {viewLabel} view
          {viewMode === mode && <CheckIcon className="ml-auto size-4" />}
        </DropdownMenuItem>
      ))}
      {viewMode === 'grid' && (
        <div className="mx-2 mb-1 mt-1.5 space-y-2 border-t pt-2 pb-2">
          <p className="text-xs text-muted-foreground">Card size</p>
          <CardSizeSlider layout={cardLayout} onSizeChange={onCardSizeChange} />
        </div>
      )}
      <hr className="my-1 border-t" />
      {children}
    </WorkspaceOverflowMenu>
  );
}
