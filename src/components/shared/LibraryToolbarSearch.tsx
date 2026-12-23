import { MagnifyingGlassIcon } from '@phosphor-icons/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export function LibraryToolbarSearch({
  className,
  label,
  placeholder,
  value,
  onChange,
  onOpenPalette,
}: {
  className?: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  onOpenPalette: () => void;
}) {
  return (
    <div className={cn('relative flex min-w-0 items-center', className)}>
      <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
      <Input
        placeholder={placeholder}
        type="search"
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-full pr-[4.25rem] pl-8"
      />
      <Button
        type="button"
        variant="ghost"
        className="absolute right-1.5 h-6 w-14 border border-border bg-muted px-1 text-xs text-muted-foreground"
        aria-label="Open command palette"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K"
        onClick={onOpenPalette}
      >
        <kbd>Ctrl+K</kbd>
      </Button>
    </div>
  );
}
