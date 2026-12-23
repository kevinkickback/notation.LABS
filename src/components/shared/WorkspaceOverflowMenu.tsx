import { DotsThreeIcon, KeyboardIcon } from '@phosphor-icons/react';
import { type ReactNode, useRef } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export function WorkspaceOverflowMenu({
  label,
  onOpenPalette,
  children,
}: {
  label: string;
  onOpenPalette: () => void;
  children: ReactNode;
}) {
  const openPaletteOnMenuClose = useRef(false);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="h-9 min-w-0 bg-muted px-2 sm:px-3"
          aria-label={label}
        >
          <DotsThreeIcon weight="bold" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-52"
        onCloseAutoFocus={() => {
          if (openPaletteOnMenuClose.current) {
            openPaletteOnMenuClose.current = false;
            onOpenPalette();
          }
        }}
      >
        {children}
        <DropdownMenuItem
          aria-keyshortcuts="Control+K"
          onSelect={() => {
            openPaletteOnMenuClose.current = true;
          }}
        >
          <KeyboardIcon className="size-4" />
          Command palette
          <kbd className="ml-auto text-xs text-muted-foreground">Ctrl+K</kbd>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
