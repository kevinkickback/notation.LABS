import {
  CaretRightIcon,
  CheckIcon,
  type Icon,
  ListIcon,
  SquaresFourIcon,
} from '@phosphor-icons/react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { hasModalOverlay } from '@/lib/uiFocus';

export const LIBRARY_VIEWS = [
  { mode: 'grid', label: 'Grid', icon: SquaresFourIcon },
  { mode: 'list', label: 'List', icon: ListIcon },
] as const;

export type LibraryViewMode = (typeof LIBRARY_VIEWS)[number]['mode'];

type PaletteItem = {
  id: string;
  label: string;
  detail?: string;
  keywords?: string;
  icon?: Icon;
  current?: boolean;
};

type PaletteChoice = PaletteItem & { run: () => void };

export type LibraryCommand = PaletteItem &
  (
    | { run: () => void; pick?: never }
    | { run?: never; pick: { searchLabel: string; choices: PaletteChoice[] } }
  );

export function libraryViewCommands(
  viewMode: LibraryViewMode,
  onViewModeChange: (mode: LibraryViewMode) => void,
): LibraryCommand[] {
  return LIBRARY_VIEWS.map(({ mode, label, icon }) => ({
    id: mode,
    label: `${label} view`,
    icon,
    current: viewMode === mode,
    run: () => onViewModeChange(mode),
  }));
}

export function LibraryCommandPalette({
  title,
  open,
  onOpenChange,
  commands,
}: {
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commands: LibraryCommand[];
}) {
  const resultsId = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingAction = useRef<(() => void) | null>(null);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [step, setStep] = useState<{
    id: string;
    query: string;
    index: number;
  } | null>(null);
  const pickedCommand = commands.find((command) => command.id === step?.id);
  const picker = pickedCommand?.pick;
  const searchLabel = picker?.searchLabel ?? 'Search commands';
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results: LibraryCommand[] = (picker?.choices ?? commands).filter(
    (item) => {
      const text = [item.label, item.detail, item.keywords]
        .join(' ')
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    },
  );
  const index = Math.min(activeIndex, results.length - 1);
  const active = results[index];
  const activeId = active && `${resultsId}-option-${index}`;

  useEffect(() => {
    if (open && activeId)
      document.getElementById(activeId)?.scrollIntoView?.({ block: 'nearest' });
  }, [activeId, open]);
  useLayoutEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        !event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.metaKey ||
        event.key.toLowerCase() !== 'k' ||
        anchorRef.current?.closest('[inert]') ||
        hasModalOverlay() ||
        document.querySelector(
          ':is([role="dialog"], [role="alertdialog"], [role="menu"])[data-state="open"]',
        )
      )
        return;

      event.preventDefault();
      onOpenChange(true);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [onOpenChange]);

  const closeOrOpen = (nextOpen: boolean) => {
    if (!nextOpen) {
      setStep(null);
      setQuery('');
      setActiveIndex(0);
    }
    onOpenChange(nextOpen);
  };

  const returnToCommands = () => {
    if (!step) return;
    setQuery(step.query);
    setActiveIndex(step.index);
    setStep(null);
    inputRef.current?.focus();
  };

  const selectCommand = (command: LibraryCommand) => {
    if (command.pick) {
      setStep({ id: command.id, query, index });
      setQuery('');
      setActiveIndex(0);
      inputRef.current?.focus();
      return;
    }
    pendingAction.current = command.run;
    closeOrOpen(false);
  };

  return (
    <>
      <span ref={anchorRef} hidden />
      <Dialog open={open} onOpenChange={closeOrOpen}>
        <DialogContent
          className="flex max-w-md flex-col gap-3 overflow-hidden"
          initialFocus="first-control"
          onCloseAutoFocus={() => {
            const run = pendingAction.current;
            pendingAction.current = null;
            if (run) queueMicrotask(run);
          }}
          onEscapeKeyDown={(event) => {
            if (!step) return;
            event.preventDefault();
            returnToCommands();
          }}
        >
          <DialogHeader className="items-start">
            {picker && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={returnToCommands}
              >
                Back to commands
              </Button>
            )}
            <DialogTitle accented className="wrap-anywhere">
              {pickedCommand?.label ?? title}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Use the arrow keys to choose and Enter to confirm.
            </DialogDescription>
          </DialogHeader>
          <Input
            ref={inputRef}
            className="shrink-0"
            role="combobox"
            aria-label={searchLabel}
            aria-expanded="true"
            aria-controls={resultsId}
            aria-autocomplete="list"
            aria-activedescendant={activeId}
            placeholder={`${searchLabel}…`}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || !active) return;
              if (event.key === 'Enter') {
                event.preventDefault();
                selectCommand(active);
              } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setActiveIndex(
                  (index + step + results.length) % results.length,
                );
              }
            }}
          />
          <div
            id={resultsId}
            role="listbox"
            aria-label={picker ? searchLabel : 'Commands'}
            className="min-h-0 max-h-72 space-y-1 overflow-y-auto overscroll-contain"
          >
            {results.map((command, optionIndex) => {
              const {
                id,
                label,
                detail,
                icon: ItemIcon,
                current,
                pick,
              } = command;
              return (
                <button
                  key={id}
                  id={`${resultsId}-option-${optionIndex}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={optionIndex === index}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground aria-selected:bg-accent aria-selected:text-accent-foreground"
                  onClick={() => selectCommand(command)}
                >
                  {ItemIcon && <ItemIcon className="size-4 shrink-0" />}
                  <span className="min-w-0 break-words">
                    {label}
                    {detail && (
                      <span className="block text-xs opacity-80">{detail}</span>
                    )}
                  </span>
                  {pick && (
                    <CaretRightIcon className="ml-auto size-4 shrink-0" />
                  )}
                  {current && (
                    <span className="ml-auto flex items-center gap-1 text-xs">
                      <CheckIcon className="size-3.5" /> Current
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {!active && (
            <output className="text-sm text-muted-foreground">
              {picker ? 'No matching results.' : 'No matching commands.'}
            </output>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
